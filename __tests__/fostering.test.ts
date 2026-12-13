import { listingFixture } from './adoptionFixtures';
import { translate, tEnumLabel } from '../i18n';
import { pluralForm } from '../i18n/plural';
import { PetSpecies } from '../services/pets';
import {
  AdoptionListingPurpose,
  AdoptionListingStatus,
  AdoptionSituation,
  FosterProvision,
} from '../services/adoption-listings';
import { AdoptionRequestStatus } from '../services/adoption-requests';
import {
  fosterProvisionLabels,
  isFosterListing,
  listingBadges,
  listingIsPublic,
  readyDate,
  requestCtaOf,
  type AdoptionViewer,
} from '../screens/adoption-screen/adoptionFormat';
import {
  EMPTY_ADOPTION_FILTERS,
  activeAdoptionFilterCount,
  tabOfParam,
  toListingQuery,
} from '../screens/adoption-screen/adoptionFilters';
import {
  EMPTY_LISTING_FORM,
  availableFromRule,
  rereviewedFieldsChanged,
  toListingDraft,
  toListingFormValues,
  type ListingFormValues,
} from '../screens/adoption-screen/listingForm';
import { validateListing } from '../screens/adoption-screen/listingValidation';

/**
 * Fostering in the app (FE-FO1, backend docs/community/fostering.md §5): a foster listing's badge,
 * call to action, visibility and ready date; the Foster tab's query; the form's purpose and foster
 * details, their checks, and what the form sends.
 */

const TODAY = '2026-12-13';

const locale = (lang: 'en' | 'sr' | 'ru' = 'en') => ({
  t: (key: string, params?: Record<string, string | number>) => translate(lang, key as any, params),
  tPlural: (n: number, keys: Record<string, string>, params?: Record<string, string | number>) =>
    translate(lang, keys[pluralForm(lang, n)] as any, { n, ...params }),
  tEnum: (name: string, v: number | null | undefined, fallback?: string) =>
    tEnumLabel(lang, name as any, v, fallback),
});

const foster = (over: Parameters<typeof listingFixture>[0] = {}) =>
  listingFixture({
    purpose: AdoptionListingPurpose.Foster,
    fosterWeeks: 6,
    fosterProvides: FosterProvision.Food | FosterProvision.VetCosts,
    fosterMayAdopt: true,
    ...over,
  });

const viewer = (over: Partial<AdoptionViewer> = {}): AdoptionViewer => ({
  signedIn: true,
  isBusiness: false,
  isUnderage: false,
  sentOpenTowardCap: 0,
  maxOpenRequests: 5,
  today: TODAY,
  ...over,
});

describe('a foster listing', () => {
  it('is told apart by its purpose; a listing with none is an adoption listing', () => {
    expect(isFosterListing(foster())).toBe(true);
    expect(isFosterListing(listingFixture())).toBe(false);
    expect(isFosterListing({})).toBe(false);
  });

  it('lists what the lister provides in the app order, in every language', () => {
    const bits = FosterProvision.Transport | FosterProvision.Food;
    expect(fosterProvisionLabels(locale(), bits)).toEqual(['Food', 'Transport']);
    expect(fosterProvisionLabels(locale('sr'), bits)).toEqual(['Hrana', 'Prevoz']);
    expect(fosterProvisionLabels(locale('ru'), bits)).toEqual(['Корм', 'Транспорт']);
    expect(fosterProvisionLabels(locale(), 0)).toEqual([]);
  });

  it('carries a "Temporary home" badge, and In a temporary home while Fostered', () => {
    expect(listingBadges(locale(), foster(), TODAY).map((b) => b.label)).toEqual([
      'Temporary home',
    ]);
    const fostered = listingBadges(
      locale(),
      foster({ status: AdoptionListingStatus.Fostered }),
      TODAY
    );
    expect(fostered.map((b) => [b.key, b.tone, b.label])).toEqual([
      ['foster', 'green', 'Temporary home'],
      ['status', 'blue', 'In a temporary home'],
    ]);
  });

  it('is not public while Fostered (the animal is in someone’s home)', () => {
    expect(listingIsPublic(foster(), TODAY)).toBe(true);
    expect(listingIsPublic(foster({ status: AdoptionListingStatus.Fostered }), TODAY)).toBe(false);
  });

  it('moves in on its ready date alone: the found-animal hold stops a new owner only', () => {
    const held = { availableFrom: '2026-12-15', foundHoldUntil: '2026-12-28' };
    expect(readyDate({ ...held, purpose: AdoptionListingPurpose.Adoption })).toBe('2026-12-28');
    expect(readyDate({ ...held, purpose: AdoptionListingPurpose.Foster })).toBe('2026-12-15');
    expect(readyDate({ availableFrom: null, foundHoldUntil: '2026-12-28', purpose: 1 })).toBeNull();
  });
});

describe('the call to action on a foster listing', () => {
  it('words an open offer as an offer', () => {
    const offered = foster({
      myRequest: { id: 5, status: AdoptionRequestStatus.Pending, decidedAt: null },
    });
    expect(requestCtaOf(offered, viewer())).toEqual({
      kind: 'viewRequest',
      requestId: 5,
      requestStatus: AdoptionRequestStatus.Pending,
      reason: 'adoption.offeredLine',
    });
  });

  it('opens the stay for its carer, and tells anyone else the animal is in a temporary home', () => {
    const fostered = foster({
      status: AdoptionListingStatus.Fostered,
      acceptsRequests: false,
      myRequest: { id: 8, status: AdoptionRequestStatus.Completed, decidedAt: null },
    });
    expect(requestCtaOf(fostered, viewer())).toEqual({
      kind: 'viewRequest',
      requestId: 8,
      requestStatus: AdoptionRequestStatus.Completed,
      reason: 'adoption.fosterStayingWithYou',
      stay: true,
    });
    expect(requestCtaOf({ ...fostered, myRequest: null }, viewer())).toEqual({
      kind: 'hidden',
      reason: 'adoption.blockFostered',
    });
    // Declined before: the stay is what the page says now.
    expect(
      requestCtaOf(
        {
          ...fostered,
          myRequest: { id: 9, status: AdoptionRequestStatus.Declined, decidedAt: null },
        },
        viewer()
      )
    ).toEqual({ kind: 'hidden', reason: 'adoption.blockFostered' });
  });

  it('says a reserved foster listing is reserved for another carer', () => {
    expect(
      requestCtaOf(
        foster({ status: AdoptionListingStatus.Reserved, acceptsRequests: false }),
        viewer()
      )
    ).toEqual({ kind: 'disabled', reason: 'adoption.blockReservedFoster' });
    expect(
      requestCtaOf(
        listingFixture({ status: AdoptionListingStatus.Reserved, acceptsRequests: false }),
        viewer()
      )
    ).toEqual({ kind: 'disabled', reason: 'adoption.blockReserved' });
  });
});

describe('the Foster tab', () => {
  it('reads the tab from the address: only "foster" is the Foster tab', () => {
    expect(tabOfParam('foster')).toBe('foster');
    expect(tabOfParam(undefined)).toBe('adopt');
    expect(tabOfParam('anything')).toBe('adopt');
  });

  it('always sends the purpose, and the weeks only on the Foster tab', () => {
    const values = { ...EMPTY_ADOPTION_FILTERS, maxFosterWeeks: 12 };
    expect(toListingQuery(values)).toMatchObject({ purpose: 0, maxFosterWeeks: undefined });
    expect(toListingQuery(values, 'foster')).toMatchObject({ purpose: 1, maxFosterWeeks: 12 });
    expect(activeAdoptionFilterCount(values)).toBe(0);
    expect(activeAdoptionFilterCount(values, 'foster')).toBe(1);
  });
});

const fosterForm = (over: Partial<ListingFormValues> = {}): ListingFormValues => ({
  ...EMPTY_LISTING_FORM,
  purpose: AdoptionListingPurpose.Foster,
  fosterWeeks: '6',
  fosterProvides: FosterProvision.Food,
  fosterMayAdopt: false,
  title: 'Maza needs a temporary home',
  species: PetSpecies.Cat,
  sex: 2,
  birthDate: '2023-12-13',
  description: 'A calm cat who needs a quiet home while her owner is in hospital.',
  situation: AdoptionSituation.WithOwner,
  city: 'Beograd',
  confirmsAdult: true,
  photos: [{ kind: 'local', uri: 'file:///a.jpg', sizeBytes: 1000, isSelected: true }],
  ...over,
});

describe('the listing form', () => {
  it('passes a complete foster listing and asks for its weeks and the keep answer', () => {
    expect(validateListing(fosterForm(), { today: TODAY, isCreate: true })).toEqual({});
    expect(
      validateListing(fosterForm({ fosterWeeks: '', fosterMayAdopt: null }), {
        today: TODAY,
        isCreate: true,
      })
    ).toEqual({
      fosterWeeks: 'adoption.errFosterWeeks',
      fosterMayAdopt: 'adoption.errFosterMayAdopt',
    });
    for (const weeks of ['0', '53', '4.5', 'x']) {
      expect(
        validateListing(fosterForm({ fosterWeeks: weeks }), { today: TODAY, isCreate: true })
          .fosterWeeks
      ).toBe('adoption.errFosterWeeks');
    }
  });

  it('asks an adoption listing nothing about fostering', () => {
    const adoption = fosterForm({
      purpose: AdoptionListingPurpose.Adoption,
      fosterWeeks: '',
      fosterMayAdopt: null,
    });
    expect(validateListing(adoption, { today: TODAY, isCreate: true })).toEqual({});
  });

  it('keeps the 8-week rule for a foster listing but not the found-animal hold', () => {
    const found = {
      species: PetSpecies.Cat,
      birthDate: '2023-01-01',
      situation: AdoptionSituation.FoundStray,
    };
    expect(availableFromRule({ ...found, purpose: 0 }, TODAY).reason).toBe('found');
    expect(availableFromRule({ ...found, purpose: 1 }, TODAY, '2026-12-28').required).toBe(false);
    const kitten = {
      species: PetSpecies.Cat,
      birthDate: '2026-12-01',
      situation: AdoptionSituation.FoundStray,
    };
    expect(availableFromRule({ ...kitten, purpose: 1 }, TODAY)).toMatchObject({
      required: true,
      reason: 'young',
    });
  });

  it('sends the foster details with a foster listing, and none with an adoption listing', () => {
    const draft = toListingDraft(fosterForm({ fosterWeeks: '08' }));
    expect(draft).toMatchObject({
      purpose: 1,
      fosterWeeks: 8,
      fosterProvides: FosterProvision.Food,
      fosterMayAdopt: false,
    });
    const adoption = toListingDraft(
      fosterForm({ purpose: 0, fosterWeeks: '8', fosterMayAdopt: true })
    );
    expect(adoption).toMatchObject({
      purpose: 0,
      fosterWeeks: null,
      fosterProvides: 0,
      fosterMayAdopt: null,
    });
  });

  it('keeps the stored purpose on an edit, whatever the values say', () => {
    const stored = listingFixture({
      purpose: 1,
      fosterWeeks: 6,
      fosterProvides: FosterProvision.Food,
      fosterMayAdopt: false,
    });
    const values = { ...toListingFormValues(stored), purpose: 0 };
    expect(toListingDraft(values, stored)).toMatchObject({ purpose: 1, fosterWeeks: 6 });
  });

  it('reads a foster listing into the form, and its foster details are reviewed content', () => {
    const stored = listingFixture({
      approvalStatus: 1,
      purpose: 1,
      fosterWeeks: 6,
      fosterProvides: FosterProvision.Food,
      fosterMayAdopt: false,
    });
    const values = toListingFormValues(stored);
    expect(values).toMatchObject({
      purpose: 1,
      fosterWeeks: '6',
      fosterProvides: FosterProvision.Food,
      fosterMayAdopt: false,
    });
    expect(rereviewedFieldsChanged(values, stored)).toBe(false);
    expect(rereviewedFieldsChanged({ ...values, fosterWeeks: '10' }, stored)).toBe(true);
    expect(
      rereviewedFieldsChanged({ ...values, fosterProvides: FosterProvision.Supplies }, stored)
    ).toBe(true);
    expect(rereviewedFieldsChanged({ ...values, fosterMayAdopt: true }, stored)).toBe(true);
  });
});
