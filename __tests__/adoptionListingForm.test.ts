import { listingFixture } from './adoptionFixtures';
import { PetSpecies, type PetResponse } from '../services/pets';
import { AdoptionSituation } from '../services/adoption-listings';
import {
  EMPTY_LISTING_FORM,
  availableFromRule,
  birthDateFromAge,
  isMixedBreed,
  listingValuesFromListing,
  listingValuesFromPet,
  photosChanged,
  rereviewedFieldsChanged,
  toListingDraft,
  toListingFormValues,
  type ListingFormValues,
} from '../screens/adoption-screen/listingForm';
import { validateListing } from '../screens/adoption-screen/listingValidation';

/** The listing form's values, mappers and checks (backend docs/community/adoption-frontend.md §2.4, §4.4). */

const TODAY = '2026-12-06';

const valid = (over: Partial<ListingFormValues> = {}): ListingFormValues => ({
  ...EMPTY_LISTING_FORM,
  title: 'Mila needs a home',
  species: PetSpecies.Dog,
  sex: 2,
  birthDate: '2024-11-20',
  size: 1,
  description: 'A calm dog who loves long walks and naps.',
  situation: AdoptionSituation.WithOwner,
  city: 'Novi Sad',
  confirmsAdult: true,
  photos: [{ kind: 'local', uri: 'file:///a.jpg', sizeBytes: 1000, isSelected: true }],
  ...over,
});

const pet = (over: Partial<PetResponse> = {}): PetResponse =>
  ({
    id: '4',
    ownerUserId: 7,
    name: 'Bela',
    type: PetSpecies.Cat,
    speciesDetail: null,
    breed: 'Mixed breed',
    sex: 2,
    dateOfBirth: '2023-03-01T00:00:00',
    photos: [
      {
        id: 1,
        name: 'a',
        src: '/files/a.jpg',
        alt: '',
        uploadedAt: '',
        fileUploadId: 9,
        isSelected: true,
      },
      {
        id: 2,
        name: 'b',
        src: 'http://x/b.jpg',
        alt: '',
        uploadedAt: '',
        fileUploadId: null,
        isSelected: false,
      },
    ],
    ...over,
  }) as PetResponse;

describe('validateListing', () => {
  const check = (values: ListingFormValues, isCreate = true, foundHoldUntil?: string | null) =>
    validateListing(values, { today: TODAY, isCreate, foundHoldUntil });

  it('passes a complete listing', () => {
    expect(check(valid())).toEqual({});
  });

  it('names every missing required field', () => {
    expect(check({ ...EMPTY_LISTING_FORM })).toEqual({
      photos: 'adoption.errPhotos',
      title: 'adoption.errTitle',
      species: 'adoption.errSpecies',
      sex: 'adoption.errSex',
      birthDate: 'adoption.errBirthDate',
      description: 'adoption.errDescription',
      situation: 'adoption.errSituation',
      city: 'adoption.errCity',
      confirmsAdult: 'adoption.errAdult',
    });
  });

  it('asks a dog for its size and an Other animal for what it is', () => {
    expect(check(valid({ size: null })).size).toBe('adoption.errSize');
    expect(check(valid({ species: PetSpecies.Cat, size: null })).size).toBeUndefined();
    expect(check(valid({ species: PetSpecies.Other, size: null })).speciesDetail).toBe(
      'adoption.errSpeciesDetail'
    );
  });

  it('refuses a photo over 10 MB and more than ten photos', () => {
    const big = valid({
      photos: [
        { kind: 'local', uri: 'file:///a.jpg', sizeBytes: 11 * 1024 * 1024, isSelected: true },
      ],
    });
    expect(check(big).photos).toBe('adoption.photoTooBig');
    const many = valid({
      photos: Array.from({ length: 11 }, (_, i) => ({
        kind: 'local' as const,
        uri: `file:///${i}.jpg`,
        sizeBytes: 1,
        isSelected: i === 0,
      })),
    });
    expect(check(many).photos).toBe('adoption.errPhotosMax');
  });

  it('keeps a birth date between 80 years ago and today', () => {
    expect(check(valid({ birthDate: '2026-12-07' })).birthDate).toBe('adoption.errBirthDateRange');
    expect(check(valid({ birthDate: '1940-01-01' })).birthDate).toBe('adoption.errBirthDateRange');
  });

  it('only asks the adult box on create', () => {
    expect(check(valid({ confirmsAdult: false }), false)).toEqual({});
  });

  it('asks a puppy younger than 8 weeks for its ready date', () => {
    const puppy = valid({ birthDate: '2026-11-20' });
    expect(check(puppy).availableFrom).toBe('adoption.errAvailableFromYoung');
    expect(check({ ...puppy, availableFrom: '2027-01-14' }).availableFrom).toBe(
      'adoption.errAvailableFromYoung'
    );
    expect(check({ ...puppy, availableFrom: '2027-01-15' }).availableFrom).toBeUndefined();
    expect(check({ ...puppy, availableFrom: '2028-01-01' }).availableFrom).toBe(
      'adoption.errAvailableFromFar'
    );
  });

  it('holds a found animal 15 days, or to its stored hold', () => {
    const found = valid({ situation: AdoptionSituation.FoundStray });
    expect(check(found).availableFrom).toBe('adoption.errAvailableFromFound');
    expect(check({ ...found, availableFrom: '2026-12-21' }).availableFrom).toBeUndefined();
    expect(check(valid({ availableFrom: '2026-12-10' }), false, '2026-12-15').availableFrom).toBe(
      'adoption.errAvailableFromFound'
    );
  });
});

describe('availableFromRule', () => {
  it('takes the later minimum and caps a year ahead', () => {
    const rule = availableFromRule(
      { species: PetSpecies.Dog, birthDate: '2026-12-01', situation: AdoptionSituation.FoundStray },
      TODAY
    );
    expect(rule).toEqual({ required: true, min: '2027-01-26', max: '2027-12-06', reason: 'young' });
    expect(
      availableFromRule({ species: PetSpecies.Dog, birthDate: '2020-01-01', situation: 0 }, TODAY)
    ).toEqual({ required: false, min: null, max: '2027-12-06', reason: null });
  });

  it('does not ask the age rule of animals other than dogs and cats', () => {
    expect(
      availableFromRule(
        { species: PetSpecies.Parrot, birthDate: '2026-12-01', situation: 0 },
        TODAY
      ).required
    ).toBe(false);
  });
});

describe('mappers', () => {
  it('reads a listing for an edit, splitting "Mixed breed" out of the breed', () => {
    const values = toListingFormValues(listingFixture({ breed: 'Mešanac' }));
    expect(values).toMatchObject({ mixedBreed: true, breed: '', confirmsAdult: true });
    expect(values.photos[0]).toMatchObject({ kind: 'kept', isSelected: true });
    expect(isMixedBreed('Mixed breed')).toBe(true);
    expect(isMixedBreed('Labrador')).toBe(false);
  });

  it('lists again with the files reused, but none from a listing taken down', () => {
    const again = listingValuesFromListing(listingFixture({ availableFrom: '2026-01-01' }));
    expect(again).toMatchObject({ availableFrom: null, confirmsAdult: false });
    expect(again.photos).toEqual([
      { kind: 'reused', src: '/files/mila.jpg', fileUploadId: 5, isSelected: true },
    ]);
    expect(listingValuesFromListing(listingFixture({ takenDown: true })).photos).toEqual([]);
  });

  it('starts from a pet with its own uploads only', () => {
    const values = listingValuesFromPet(pet(), { ...EMPTY_LISTING_FORM, city: 'Niš' });
    expect(values).toMatchObject({
      petId: 4,
      name: 'Bela',
      species: PetSpecies.Cat,
      mixedBreed: true,
      sex: 2,
      birthDate: '2023-03-01',
      city: 'Niš',
    });
    expect(values.photos).toHaveLength(1);
  });

  it('works out a birth date from an approximate age', () => {
    expect(birthDateFromAge(2, 3, TODAY)).toBe('2024-09-06');
  });

  it('writes "Mixed breed" in the lister\'s language', () => {
    expect(toListingDraft(valid({ mixedBreed: true }), undefined, 'sr').breed).toBe('Mešanac');
    expect(toListingDraft(valid({ name: '  ', breed: ' Lab ' })).breed).toBe('Lab');
    expect(toListingDraft(valid({ name: '  ' })).name).toBeNull();
  });

  it('sends photos on an edit only when the set or the cover changed', () => {
    const listing = listingFixture({
      photos: [
        { id: 1, src: '/a', fileUploadId: 5, isSelected: true, alt: '', name: 'a' },
        { id: 2, src: '/b', fileUploadId: 6, isSelected: false, alt: '', name: 'b' },
      ],
    });
    const values = toListingFormValues(listing);
    expect(photosChanged(values, listing)).toBe(false);
    expect(toListingDraft(values, listing).photosChanged).toBe(false);
    const cover = {
      ...values,
      photos: values.photos.map((p, i) => ({ ...p, isSelected: i === 1 })),
    };
    expect(photosChanged(cover, listing)).toBe(true);
    // The cover alone does not send it back to review; a new file does.
    expect(rereviewedFieldsChanged(cover, listing)).toBe(false);
    const added = {
      ...values,
      photos: [...values.photos, { kind: 'local' as const, uri: 'file:///c', isSelected: false }],
    };
    expect(rereviewedFieldsChanged(added, listing)).toBe(true);
  });

  it('keeps a stored "Mixed breed" in its own language on an edit', () => {
    const listing = listingFixture({ breed: 'Mešanac' });
    expect(toListingDraft(toListingFormValues(listing), listing, 'en').breed).toBe('Mešanac');
  });

  it('sends an approved listing back to review for its texts, not its tri-states', () => {
    const listing = listingFixture();
    const values = toListingFormValues(listing);
    expect(rereviewedFieldsChanged({ ...values, goodWithDogs: true }, listing)).toBe(false);
    expect(
      rereviewedFieldsChanged({ ...values, description: values.description + '!' }, listing)
    ).toBe(true);
  });
});
