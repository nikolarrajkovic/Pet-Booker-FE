/**
 * How adoption listings read (backend docs/community/adoption-frontend.md §2.4, §4.1, §4.3): ages,
 * facts, badges, the contact checks, every row of the request button's table, and when a listing
 * is public.
 */
import { tEnumLabel, translate } from '../i18n';
import { pluralForm } from '../i18n/plural';
import {
  ageLabel,
  confirmByDate,
  confirmDue,
  containsContactDetails,
  contactLink,
  isStale,
  listingBadges,
  listingFacts,
  listingIsPublic,
  readyDate,
  requestBadge,
  requestCtaOf,
  type AdoptionLocale,
  type AdoptionViewer,
} from '../screens/adoption-screen/adoptionFormat';
import { AdoptionListingStatus, type AdoptionListingDto } from '../services/adoption-listings';
import { AdoptionRequestStatus } from '../services/adoption-requests';
import { ApprovalStatus } from '../services/service-providers';

const locale = (lang: 'en' | 'sr' | 'ru' = 'en'): AdoptionLocale => ({
  t: (key, params) => translate(lang, key, params),
  tPlural: (n, keys, params) =>
    translate(lang, keys[pluralForm(lang, n)], { n, count: n, ...params }),
  tEnum: (name, value, fallback) => tEnumLabel(lang, name, value, fallback),
});

const TODAY = '2026-12-03';

const listing = (over: Partial<AdoptionListingDto> = {}): AdoptionListingDto => ({
  id: 12,
  listedBy: { id: 3, displayName: 'Ana P.', avatarUrl: null },
  petId: null,
  title: 'Mila traži dom',
  name: 'Mila',
  species: 1,
  speciesDetail: null,
  breed: 'Mešanac',
  sex: 2,
  birthDate: '2024-11-20',
  isBirthDateEstimated: true,
  availableFrom: null,
  foundHoldUntil: null,
  ageBand: 2,
  size: 1,
  color: 'Black',
  description: 'A calm dog.',
  goodWithChildren: null,
  goodWithDogs: null,
  goodWithCats: null,
  houseTrained: null,
  isVaccinated: null,
  isDewormed: null,
  isSterilized: null,
  isMicrochipped: null,
  healthNotes: null,
  situation: 0,
  city: 'Novi Sad',
  municipality: null,
  adopterRequirements: null,
  purpose: 0,
  fosterWeeks: null,
  fosterProvides: 0,
  fosterMayAdopt: null,
  photos: [],
  photoUrl: null,
  approvalStatus: ApprovalStatus.Approved,
  declineReason: null,
  moderationFlags: null,
  createdByAdminUserId: null,
  status: AdoptionListingStatus.Available,
  takenDown: false,
  takenDownAt: null,
  reservedAt: null,
  closedAt: null,
  lastConfirmedAt: '2026-11-30T10:00:00Z',
  acceptsRequests: true,
  isMine: false,
  openRequestCount: null,
  pendingRequestCount: null,
  myRequest: null,
  acceptedRequest: null,
  acceptCount: null,
  releaseCount: null,
  createdAt: '2026-11-01T10:00:00Z',
  updatedAt: '2026-11-01T10:00:00Z',
  ...over,
});

describe('ageLabel', () => {
  it.each([
    ['2026-11-20', false, 'under a month'],
    ['2026-11-03', false, '1 month'],
    ['2026-07-01', false, '5 months'],
    ['2025-12-03', false, '1 year'],
    ['2024-11-20', true, 'about 2 years'],
    ['2026-11-20', true, 'under a month'],
  ])('born %s (estimated %s) reads "%s"', (born, estimated, expected) => {
    expect(ageLabel(locale(), born, estimated, TODAY)).toBe(expected);
  });

  it('counts in the language the reader has', () => {
    expect(ageLabel(locale('sr'), '2023-10-01', false, TODAY)).toBe('3 godine');
    expect(ageLabel(locale('ru'), '2021-10-01', false, TODAY)).toBe('5 лет');
    expect(ageLabel(locale('ru'), '2026-07-01', true, TODAY)).toBe('примерно 5 месяцев');
  });
});

describe('listingFacts', () => {
  it('shows the age band for dogs and cats only', () => {
    expect(listingFacts(locale(), listing(), TODAY)).toEqual([
      'Dog',
      'Mešanac',
      'Female',
      'about 2 years',
      'Adult',
      'Medium (10–25 kg)',
      'Black',
    ]);
    expect(
      listingFacts(
        locale(),
        listing({
          species: 64,
          speciesDetail: 'Patuljasti zec',
          ageBand: 2,
          size: null,
          breed: null,
          color: null,
          sex: 3,
        }),
        TODAY
      )
    ).toEqual(['Patuljasti zec', 'Unknown', 'about 2 years']);
  });
});

describe('badges', () => {
  it("marks a reserved listing, the viewer's open request and a ready date ahead", () => {
    const badges = listingBadges(
      locale(),
      listing({
        status: AdoptionListingStatus.Reserved,
        myRequest: { id: 4, status: AdoptionRequestStatus.Pending, decidedAt: null },
        availableFrom: '2026-12-20',
      }),
      TODAY
    );
    expect(badges.map((b) => [b.key, b.tone, b.label])).toEqual([
      ['status', 'amber', 'Reserved'],
      ['requested', 'brand', 'Requested'],
      ['readyFrom', 'grey', 'Ready from Dec 20, 2026'],
    ]);
  });

  it('shows nothing on an available listing ready now', () => {
    expect(listingBadges(locale(), listing({ availableFrom: '2026-12-03' }), TODAY)).toEqual([]);
  });

  it('colours a request by its status', () => {
    expect(requestBadge(AdoptionRequestStatus.Pending)).toBe('amber');
    expect(requestBadge(AdoptionRequestStatus.Accepted)).toBe('green');
    expect(requestBadge(AdoptionRequestStatus.Declined)).toBe('red');
    expect(requestBadge(AdoptionRequestStatus.Completed)).toBe('blue');
    expect(requestBadge(AdoptionRequestStatus.Closed)).toBe('grey');
  });
});

describe('contacts', () => {
  it('links a phone number or an e-mail, nothing else', () => {
    expect(contactLink('+381 64 123 45 67')).toBe('tel:+381641234567');
    expect(contactLink('064/123-4567')).toBe('tel:0641234567');
    expect(contactLink('ana@example.com')).toBe('mailto:ana@example.com');
    expect(contactLink('Viber after 6pm')).toBeNull();
    expect(contactLink('')).toBeNull();
  });

  it.each([
    'Call me on 064 123 45 67',
    'Pišite na ana@example.com',
    'See www.example.com/mila',
    'https://instagram.com/mila',
    'Imam Viber',
    'Найдите меня в телеграм',
    'Follow @mila_dog',
    'pets.rs/mila',
  ])('finds a way to reach someone in "%s"', (text) => {
    expect(containsContactDetails(text)).toBe(true);
  });

  it.each([
    'Dinamičan pas, voli decu.',
    'We adopted our last dog in 2019.',
    'Two dogs between 2019-2021, both very happy.',
    'Imamo dvorište od 300 m2.',
    '',
  ])('lets ordinary text through: "%s"', (text) => {
    expect(containsContactDetails(text)).toBe(false);
  });
});

describe('requestCtaOf (first match wins)', () => {
  const viewer = (over: Partial<AdoptionViewer> = {}): AdoptionViewer => ({
    signedIn: true,
    isBusiness: false,
    isUnderage: false,
    sentOpenTowardCap: 1,
    maxOpenRequests: 5,
    today: TODAY,
    ...over,
  });

  it('1: a guest is offered the request, signing in first', () => {
    expect(requestCtaOf(listing(), viewer({ signedIn: false }))).toEqual({
      kind: 'request',
      requiresSignIn: true,
      readyFrom: null,
    });
  });

  it('2: a business login is told it needs a personal account', () => {
    expect(requestCtaOf(listing(), viewer({ isBusiness: true }))).toEqual({
      kind: 'hidden',
      reason: 'adoption.blockProviderProfile',
    });
  });

  it('3: the lister gets the owner panel', () => {
    expect(requestCtaOf(listing({ isMine: true }), viewer())).toEqual({ kind: 'owner' });
  });

  it('4: an open request of the viewer is opened, not sent twice', () => {
    const accepted = listing({
      status: AdoptionListingStatus.Reserved,
      myRequest: { id: 4, status: AdoptionRequestStatus.Accepted, decidedAt: null },
    });
    expect(requestCtaOf(accepted, viewer())).toEqual({
      kind: 'viewRequest',
      requestId: 4,
      requestStatus: AdoptionRequestStatus.Accepted,
      reason: 'adoption.requestedLine',
    });
  });

  it.each([
    [
      '5: declined before',
      { myRequest: { id: 4, status: AdoptionRequestStatus.Declined, decidedAt: null } },
      {},
      { kind: 'disabled', reason: 'adoption.blockDeclinedBefore' },
    ],
    [
      '6: reserved',
      { status: AdoptionListingStatus.Reserved, acceptsRequests: false },
      {},
      { kind: 'disabled', reason: 'adoption.blockReserved' },
    ],
    [
      '7: adopted',
      { status: AdoptionListingStatus.Adopted, acceptsRequests: false },
      {},
      { kind: 'hidden', reason: 'adoption.blockAdopted' },
    ],
    [
      '8: not taking requests',
      { acceptsRequests: false },
      {},
      { kind: 'disabled', reason: 'adoption.blockNotAccepting' },
    ],
    [
      '9: under 18',
      {},
      { isUnderage: true },
      { kind: 'disabled', reason: 'adoption.blockUnderage' },
    ],
    [
      '10: at the cap',
      {},
      { sentOpenTowardCap: 5 },
      { kind: 'disabled', reason: 'adoption.blockOpenRequestLimit' },
    ],
  ])('%s', (_name, over, viewerOver, expected) => {
    expect(requestCtaOf(listing(over as Partial<AdoptionListingDto>), viewer(viewerOver))).toEqual(
      expected
    );
  });

  it('10: no pre-check while the summary is loading or the member has no cap', () => {
    expect(requestCtaOf(listing(), viewer({ sentOpenTowardCap: null })).kind).toBe('request');
    expect(
      requestCtaOf(listing(), viewer({ sentOpenTowardCap: 9, maxOpenRequests: null })).kind
    ).toBe('request');
  });

  it('11: otherwise the request, with the ready date when it is ahead', () => {
    expect(requestCtaOf(listing({ availableFrom: '2026-12-20' }), viewer())).toEqual({
      kind: 'request',
      requiresSignIn: false,
      readyFrom: '2026-12-20',
    });
  });
});

describe('freshness and visibility', () => {
  const mine = (over: Partial<AdoptionListingDto> = {}) => listing({ isMine: true, ...over });

  it('asks the lister to confirm after 30 days and hides the listing after 45', () => {
    expect(confirmDue(mine({ lastConfirmedAt: '2026-11-04T09:00:00Z' }), TODAY)).toBe(false);
    expect(confirmDue(mine({ lastConfirmedAt: '2026-11-03T09:00:00Z' }), TODAY)).toBe(true);
    expect(confirmDue(listing({ lastConfirmedAt: '2026-10-01T09:00:00Z' }), TODAY)).toBe(false);
    expect(isStale(mine({ lastConfirmedAt: '2026-10-19T09:00:00Z' }), TODAY)).toBe(true);
    expect(isStale(mine({ lastConfirmedAt: '2026-10-20T09:00:00Z' }), TODAY)).toBe(false);
    expect(isStale(mine({ lastConfirmedAt: null }), TODAY)).toBe(false);
    expect(
      isStale(
        mine({ status: AdoptionListingStatus.Reserved, lastConfirmedAt: '2026-01-01T00:00:00Z' }),
        TODAY
      )
    ).toBe(false);
  });

  it("takes the server's word on staleness when it came with the listing", () => {
    // A day apart from this device's count either way: the server decides.
    expect(
      isStale(mine({ lastConfirmedAt: '2026-10-20T09:00:00Z', isUnconfirmed: true }), TODAY)
    ).toBe(true);
    expect(
      isStale(mine({ lastConfirmedAt: '2026-10-19T09:00:00Z', isUnconfirmed: false }), TODAY)
    ).toBe(false);
    // Never for a listing freshness doesn't apply to, whatever the flag says.
    expect(
      isStale(
        mine({
          status: AdoptionListingStatus.Withdrawn,
          lastConfirmedAt: '2026-01-01T00:00:00Z',
          isUnconfirmed: true,
        }),
        TODAY
      )
    ).toBe(false);
  });

  it("says by when to confirm: the server's date, else 45 days after the last confirmation", () => {
    expect(
      confirmByDate(
        mine({ lastConfirmedAt: '2026-11-03T09:00:00Z', confirmBy: '2026-12-18T09:00:00Z' }),
        TODAY
      )?.toISOString()
    ).toBe('2026-12-18T09:00:00.000Z');
    expect(
      confirmByDate(mine({ lastConfirmedAt: '2026-11-03T09:00:00Z' }), TODAY)?.toISOString()
    ).toBe('2026-12-18T09:00:00.000Z');
    expect(
      confirmByDate(
        mine({ status: AdoptionListingStatus.Reserved, lastConfirmedAt: '2026-11-03T09:00:00Z' }),
        TODAY
      )
    ).toBeNull();
  });

  it('is public only when approved, up, open or adopted, and fresh', () => {
    expect(listingIsPublic(listing(), TODAY)).toBe(true);
    expect(listingIsPublic(listing({ status: AdoptionListingStatus.Adopted }), TODAY)).toBe(true);
    for (const over of [
      { approvalStatus: ApprovalStatus.Pending },
      { approvalStatus: ApprovalStatus.Declined },
      { status: AdoptionListingStatus.Withdrawn },
      { takenDown: true },
      { lastConfirmedAt: '2026-09-01T00:00:00Z' },
    ]) {
      expect(listingIsPublic(listing(over), TODAY)).toBe(false);
    }
  });

  it('is ready on the later of the ready date and the found-animal hold', () => {
    expect(readyDate(listing())).toBeNull();
    expect(readyDate(listing({ availableFrom: '2026-12-10' }))).toBe('2026-12-10');
    expect(readyDate(listing({ availableFrom: '2026-12-10', foundHoldUntil: '2026-12-15' }))).toBe(
      '2026-12-15'
    );
  });
});
