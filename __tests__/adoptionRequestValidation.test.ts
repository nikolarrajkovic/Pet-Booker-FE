import {
  contactChoiceOptions,
  contactValue,
  isPhoneOrEmail,
} from '../screens/adoption-screen/contactChoice';
import {
  EMPTY_REQUEST_FORM,
  requestFormFromUser,
  toRequestWrite,
  type RequestFormValues,
} from '../screens/adoption-screen/requestForm';
import { validateRequest } from '../screens/adoption-screen/requestValidation';
import { requestActionsFor } from '../screens/adoption-screen/requestActions';
import { requestBanner } from '../screens/adoption-screen/components/RequestBanners';
import { validateContactReply } from '../screens/adoption-screen/components/AcceptRequestDialog';
import { adoptionTileTarget } from '../screens/adoption-screen/useAdoptionCounts';
import { petFormSeedFromListing } from '../screens/add-pet-screen/petForm';
import { AdoptionListingStatus } from '../services/adoption-listings';
import { AdoptionRequestStatus } from '../services/adoption-requests';
import { listingFixture, requestFixture } from './adoptionFixtures';

/**
 * The request form's rules and body, the contact choice, and what each side of a request may do
 * (backend docs/community/adoption-frontend.md §2.4, §4.2, §4.4, §6.3.6).
 */

jest.mock('../context/AuthContext', () => ({ useAuth: () => ({}) }));

const user = { phone: '+381 64 123 4567', email: 'marko@example.rs', address: { city: 'Niš' } };

const filled = (over: Partial<RequestFormValues> = {}): RequestFormValues => ({
  ...EMPTY_REQUEST_FORM,
  message: 'We have a fenced yard and plenty of time for walks.',
  city: 'Niš',
  housingType: 1,
  yardType: 2,
  isRenting: false,
  hasChildren: false,
  hasOtherPets: false,
  hoursAlone: '4',
  contact: { kind: 'phone', other: '' },
  confirmsAdult: true,
  ...over,
});

describe('validateRequest', () => {
  it('passes a complete form', () => {
    expect(validateRequest(filled(), { consentShown: false, user })).toEqual({});
  });

  it('names every missing answer of an empty form', () => {
    const errors = validateRequest(EMPTY_REQUEST_FORM, { consentShown: true, user });
    expect(errors).toEqual({
      message: 'adoption.errMessage',
      city: 'adoption.errYourCity',
      housingType: 'adoption.errHousing',
      yardType: 'adoption.errYard',
      isRenting: 'adoption.errRenting',
      hasChildren: 'adoption.errChildren',
      hasOtherPets: 'adoption.errOtherPets',
      hoursAlone: 'adoption.errHours',
      contact: 'adoption.errContactChoose',
      confirmsAdult: 'adoption.errAdult',
      acceptsAgreement: 'agreement.consentError',
    });
  });

  it('asks the landlord question only of a renter, and the details only with other pets', () => {
    const errors = validateRequest(filled({ isRenting: true, hasOtherPets: true }), {
      consentShown: false,
      user,
    });
    expect(errors.landlordAllowsPets).toBe('adoption.errLandlord');
    expect(errors.otherPetsDetails).toBe('adoption.errOtherPetsDetails');
  });

  it('keeps contacts out of the texts until the giver accepts', () => {
    const errors = validateRequest(
      filled({
        message: 'Call me on 064 123 4567 any time, I would love to meet her.',
        hasOtherPets: true,
        otherPetsDetails: 'One cat, see instagram @marko',
        experience: 'Write to marko@example.rs',
      }),
      { consentShown: false, user }
    );
    expect(errors.message).toBe('adoption.errContactInText');
    expect(errors.otherPetsDetails).toBe('adoption.errContactInText');
    expect(errors.experience).toBe('adoption.errContactInText');
  });

  it('bounds the message and the hours', () => {
    expect(
      validateRequest(filled({ message: 'Too short' }), { consentShown: false, user }).message
    ).toBe('adoption.errMessage');
    expect(
      validateRequest(filled({ hoursAlone: '25' }), { consentShown: false, user }).hoursAlone
    ).toBe('adoption.errHours');
    expect(
      validateRequest(filled({ hoursAlone: '0' }), { consentShown: false, user }).hoursAlone
    ).toBe(undefined);
  });

  it('wants a phone number or an e-mail as "Something else"', () => {
    const other = (text: string) =>
      validateRequest(filled({ contact: { kind: 'other', other: text } }), {
        consentShown: false,
        user,
      }).contact;
    expect(other('Viber after 6pm')).toBe('adoption.errContactFormat');
    expect(other('+381 (64) 123-45-67')).toBeUndefined();
    expect(other('ana@example.rs')).toBeUndefined();
  });

  it('asks for the agreement consent only while it is shown', () => {
    expect(validateRequest(filled(), { consentShown: true, user }).acceptsAgreement).toBe(
      'agreement.consentError'
    );
    expect(
      validateRequest(filled({ acceptsAgreement: true }), { consentShown: true, user })
        .acceptsAgreement
    ).toBeUndefined();
  });
});

describe('toRequestWrite', () => {
  it('sends the chosen contact, trimmed text, and nulls for what does not apply', () => {
    const write = toRequestWrite(
      filled({
        message: '  We have a fenced yard and plenty of time for walks.  ',
        landlordAllowsPets: true,
        otherPetsDetails: 'left over',
        experience: '   ',
        acceptsAgreement: true,
      }),
      12,
      { consentShown: false, user }
    );
    expect(write).toEqual({
      adoptionListingId: 12,
      message: 'We have a fenced yard and plenty of time for walks.',
      city: 'Niš',
      housingType: 1,
      yardType: 2,
      isRenting: false,
      landlordAllowsPets: null,
      hasChildren: false,
      hasOtherPets: false,
      otherPetsDetails: null,
      experience: null,
      hoursAlonePerDay: 4,
      fosterWeeksOffered: null,
      requesterContact: '+381 64 123 4567',
      confirmsAdult: true,
      acceptsAgreement: false,
    });
    expect(write).not.toHaveProperty('agreementVersion');
  });

  it('sends the consent while it is shown', () => {
    const write = toRequestWrite(filled({ acceptsAgreement: true }), 12, {
      consentShown: true,
      user,
    });
    expect(write.acceptsAgreement).toBe(true);
  });

  it('prefills only the city from the member', () => {
    expect(requestFormFromUser(user)).toEqual({ ...EMPTY_REQUEST_FORM, city: 'Niš' });
    expect(requestFormFromUser(null).city).toBe('');
  });
});

describe('contact choice', () => {
  it('offers the account phone and e-mail when present, and always "Something else"', () => {
    expect(contactChoiceOptions(user)).toEqual(['phone', 'email', 'other']);
    expect(contactChoiceOptions({ phone: '', email: 'a@b.rs' })).toEqual(['email', 'other']);
    expect(contactChoiceOptions(null)).toEqual(['other']);
  });

  it('reads the value of the chosen kind, and nothing for no choice', () => {
    expect(contactValue({ kind: 'email', other: '' }, user)).toBe('marko@example.rs');
    expect(contactValue({ kind: 'other', other: ' 064 1234567 ' }, user)).toBe('064 1234567');
    expect(contactValue({ kind: null, other: 'x' }, user)).toBe('');
  });

  it('tells a phone number or an e-mail from anything else', () => {
    expect(isPhoneOrEmail('+381641234567')).toBe(true);
    expect(isPhoneOrEmail('064 123')).toBe(false);
    expect(isPhoneOrEmail('ana@example')).toBe(false);
  });

  it('bounds the accept dialog reply at 5 to 200 characters', () => {
    expect(validateContactReply({ kind: null, other: '' }, user)).toBe('adoption.errReplyChoose');
    expect(validateContactReply({ kind: 'other', other: 'Hi' }, user)).toBe(
      'adoption.errReplyLength'
    );
    expect(validateContactReply({ kind: 'other', other: 'Viber after 6pm' }, user)).toBeNull();
    expect(validateContactReply({ kind: 'other', other: 'x'.repeat(201) }, user)).toBe(
      'adoption.errReplyLength'
    );
  });
});

describe('requestActionsFor', () => {
  it('lets the lister accept or decline a pending request', () => {
    expect(requestActionsFor(requestFixture())).toMatchObject({
      accept: true,
      acceptBlockedReserved: false,
      decline: true,
      release: false,
      complete: false,
      withdraw: false,
    });
  });

  it('blocks Accept while the listing is reserved for another request', () => {
    const reserved = requestFixture();
    reserved.adoptionListing.status = AdoptionListingStatus.Reserved;
    expect(requestActionsFor(reserved).acceptBlockedReserved).toBe(true);
  });

  it('lets the lister complete or release an accepted request', () => {
    expect(
      requestActionsFor(requestFixture({ status: AdoptionRequestStatus.Accepted }))
    ).toMatchObject({ complete: true, release: true, accept: false, decline: false });
  });

  it('lets the requester withdraw while open, and nobody act on a closed request', () => {
    const mine = { isMine: true, isForMyListing: false };
    expect(requestActionsFor(requestFixture(mine)).withdraw).toBe(true);
    expect(
      requestActionsFor(requestFixture({ ...mine, status: AdoptionRequestStatus.Accepted }))
        .withdraw
    ).toBe(true);
    expect(
      Object.values(
        requestActionsFor(requestFixture({ ...mine, status: AdoptionRequestStatus.Declined }))
      ).some(Boolean)
    ).toBe(false);
  });

  it('gives an admin read-only access', () => {
    expect(
      Object.values(requestActionsFor(requestFixture({ isForMyListing: false }))).some(Boolean)
    ).toBe(false);
  });
});

describe('requestBanner', () => {
  const takenDown = () => {
    const request = requestFixture();
    request.adoptionListing.takenDown = true;
    return request;
  };

  // The fixture's request was sent on 2026-12-02.
  const TODAY = '2026-12-03';
  const sent = (over: Parameters<typeof requestFixture>[0] = {}) =>
    requestFixture({ isMine: true, isForMyListing: false, ...over });

  it('warns the requester of a taken-down listing and tells the lister', () => {
    expect(requestBanner({ ...takenDown(), isMine: true, isForMyListing: false }, TODAY)?.key).toBe(
      'adoption.listingRemovedSafety'
    );
    expect(requestBanner(takenDown(), TODAY)?.key).toBe('adoption.listingTakenDownLister');
  });

  it('warns both sides of a request moderators closed', () => {
    expect(requestBanner(requestFixture({ closedByModerator: true }), TODAY)?.key).toBe(
      'adoption.requestClosedByModerators'
    );
  });

  it('tells a waiting requester the animal is reserved for someone else, and since when', () => {
    const request = sent();
    request.adoptionListing.status = AdoptionListingStatus.Reserved;
    expect(requestBanner(request, TODAY)?.key).toBe('adoption.reservedForOther');
    request.adoptionListing.reservedAt = '2026-12-01T09:00:00Z';
    const banner = requestBanner(request, TODAY);
    expect(banner?.key).toBe('adoption.reservedForOtherSince');
    expect(banner?.date).toBeTruthy();
    expect(requestBanner(requestFixture(), TODAY)).toBeNull();
  });

  it('says a request of the member has had no answer from day 7, and from day 30 that it lapsed', () => {
    expect(requestBanner(sent(), '2026-12-08')).toBeNull();
    expect(requestBanner(sent(), '2026-12-09')).toEqual({
      tone: 'info',
      key: 'adoption.noAnswerYet',
      days: 7,
    });
    expect(requestBanner(sent(), '2027-01-01')).toEqual({
      tone: 'info',
      key: 'adoption.noAnswerLapsed',
      days: 30,
    });
    // Not for the lister, an answered request, or one paused behind a reservation.
    expect(requestBanner(requestFixture(), '2027-01-01')).toBeNull();
    expect(
      requestBanner(sent({ status: AdoptionRequestStatus.Accepted }), '2027-01-01')
    ).toBeNull();
    const paused = sent();
    paused.adoptionListing.status = AdoptionListingStatus.Reserved;
    expect(requestBanner(paused, '2027-01-01')?.key).toBe('adoption.reservedForOther');
  });
});

describe('adoptionTileTarget', () => {
  it('opens what waits for an answer, then an accepted request, else the list', () => {
    expect(adoptionTileTarget({ receivedPending: 2, sentAccepted: 1 })).toEqual({
      name: 'MyAdoptions',
      params: { tab: 'received' },
    });
    expect(adoptionTileTarget({ receivedPending: 0, sentAccepted: 1 })).toEqual({
      name: 'MyAdoptions',
      params: { tab: 'sent' },
    });
    expect(adoptionTileTarget({ receivedPending: null, sentAccepted: null })).toEqual({
      name: 'AdoptionList',
    });
  });
});

describe('petFormSeedFromListing', () => {
  it('fills a new pet from the listing, with no photos and no id', () => {
    const seed = petFormSeedFromListing(
      listingFixture({ name: 'Mila', species: 1, breed: 'Mešanac', sex: 2 })
    );
    expect(seed).toMatchObject({
      id: '',
      name: 'Mila',
      petTypeNum: 1,
      breed: 'Mešanac',
      sexNum: 2,
      dateOfBirth: '2024-11-20',
      image: null,
    });
    expect(seed.photos).toBeUndefined();
  });

  it('leaves an unknown sex for the adopter to choose', () => {
    expect(petFormSeedFromListing(listingFixture({ sex: 3 })).sexNum).toBeUndefined();
  });
});
