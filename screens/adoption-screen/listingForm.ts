import { translate } from '../../i18n';
import { PetSpecies, type PetResponse } from '../../services/pets';
import { addToDateOnly } from '../pet-health-record-form-screen/healthDates';
import {
  ADOPTION_FOUND_HOLD_DAYS,
  ADOPTION_MIN_HANDOVER_DAYS,
  AdoptionListingPurpose,
  AdoptionSituation,
  type AdoptionListingDraft,
  type AdoptionListingDto,
  type ListingPhotoInput,
} from '../../services/adoption-listings';

/**
 * The listing form's values and the mappers around them (backend
 * `docs/community/adoption-frontend.md` §2.4). Dates are "YYYY-MM-DD"; tri-states are
 * `boolean | null` (null = not tested / unknown). Fostering (FE-FO1, `fostering.md` §5.2): the
 * purpose, chosen on create and fixed after it, and a foster listing's three details.
 */
export type ListingFormValues = {
  /** `AdoptionListingPurpose`. */
  purpose: number;
  /** As typed: the number of weeks (1–52) for a foster listing. */
  fosterWeeks: string;
  /** `FosterProvision` bits. */
  fosterProvides: number;
  /** "The carer may keep the animal at the end"; null = not answered yet. */
  fosterMayAdopt: boolean | null;
  petId: number | null;
  title: string;
  name: string;
  species: number | null;
  speciesDetail: string;
  breed: string;
  mixedBreed: boolean;
  sex: number | null;
  birthDate: string | null;
  isBirthDateEstimated: boolean;
  availableFrom: string | null;
  size: number | null;
  color: string;
  description: string;
  goodWithChildren: boolean | null;
  goodWithDogs: boolean | null;
  goodWithCats: boolean | null;
  houseTrained: boolean | null;
  isVaccinated: boolean | null;
  isDewormed: boolean | null;
  isSterilized: boolean | null;
  isMicrochipped: boolean | null;
  healthNotes: string;
  situation: number | null;
  city: string;
  municipality: string;
  adopterRequirements: string;
  confirmsAdult: boolean;
  photos: ListingPhotoInput[];
};

export const EMPTY_LISTING_FORM: ListingFormValues = {
  purpose: AdoptionListingPurpose.Adoption,
  fosterWeeks: '',
  fosterProvides: 0,
  fosterMayAdopt: null,
  petId: null,
  title: '',
  name: '',
  species: null,
  speciesDetail: '',
  breed: '',
  mixedBreed: false,
  sex: null,
  birthDate: null,
  isBirthDateEstimated: false,
  availableFrom: null,
  size: null,
  color: '',
  description: '',
  goodWithChildren: null,
  goodWithDogs: null,
  goodWithCats: null,
  houseTrained: null,
  isVaccinated: null,
  isDewormed: null,
  isSterilized: null,
  isMicrochipped: null,
  healthNotes: '',
  situation: null,
  city: '',
  municipality: '',
  adopterRequirements: '',
  confirmsAdult: false,
  photos: [],
};

/** "Mixed breed" as stored: a breed value in the lister's language, not a flag. */
const MIXED_BREED_VALUES = (['en', 'sr', 'ru'] as const).map((lang) =>
  translate(lang, 'adoption.mixedBreedValue')
);
export const isMixedBreed = (breed: string | null | undefined) =>
  !!breed && MIXED_BREED_VALUES.includes(breed.trim());

const day = (value: string | null | undefined) => (value ? value.slice(0, 10) : null);

/** A foster listing's values (the purpose decides which details the form shows and sends). */
export const isFosterValues = (values: Pick<ListingFormValues, 'purpose'>) =>
  values.purpose === AdoptionListingPurpose.Foster;

function fromDto(dto: AdoptionListingDto, photos: ListingPhotoInput[]): ListingFormValues {
  return {
    purpose: dto.purpose ?? AdoptionListingPurpose.Adoption,
    fosterWeeks: dto.fosterWeeks != null ? String(dto.fosterWeeks) : '',
    fosterProvides: dto.fosterProvides ?? 0,
    fosterMayAdopt: dto.fosterMayAdopt ?? null,
    petId: dto.petId,
    title: dto.title,
    name: dto.name ?? '',
    species: dto.species,
    speciesDetail: dto.speciesDetail ?? '',
    breed: isMixedBreed(dto.breed) ? '' : (dto.breed ?? ''),
    mixedBreed: isMixedBreed(dto.breed),
    sex: dto.sex || null,
    birthDate: day(dto.birthDate),
    isBirthDateEstimated: dto.isBirthDateEstimated,
    availableFrom: day(dto.availableFrom),
    size: dto.size,
    color: dto.color ?? '',
    description: dto.description,
    goodWithChildren: dto.goodWithChildren,
    goodWithDogs: dto.goodWithDogs,
    goodWithCats: dto.goodWithCats,
    houseTrained: dto.houseTrained,
    isVaccinated: dto.isVaccinated,
    isDewormed: dto.isDewormed,
    isSterilized: dto.isSterilized,
    isMicrochipped: dto.isMicrochipped,
    healthNotes: dto.healthNotes ?? '',
    situation: dto.situation,
    city: dto.city,
    municipality: dto.municipality ?? '',
    adopterRequirements: dto.adopterRequirements ?? '',
    confirmsAdult: true,
    photos,
  };
}

/** Editing a listing: its own photos are kept rows. */
export function toListingFormValues(dto: AdoptionListingDto): ListingFormValues {
  return fromDto(
    dto,
    dto.photos.map((photo) => ({ kind: 'kept', photo, isSelected: photo.isSelected }))
  );
}

/**
 * "List again" from an Adopted or Withdrawn listing: everything but the statuses and the ready
 * date; its files reused, or none from a taken-down listing (the API refuses those files).
 */
export function listingValuesFromListing(dto: AdoptionListingDto): ListingFormValues {
  const photos: ListingPhotoInput[] = dto.takenDown
    ? []
    : dto.photos
        .filter((p) => (p.fileUploadId ?? 0) > 0)
        .map((p) => ({
          kind: 'reused',
          src: p.src,
          fileUploadId: p.fileUploadId!,
          isSelected: p.isSelected,
        }));
  return { ...fromDto(dto, photos), petId: dto.petId, availableFrom: null, confirmsAdult: false };
}

/** "Start from one of my pets": its name, kind, breed, sex, birth date and photos. */
export function listingValuesFromPet(
  pet: PetResponse,
  base: ListingFormValues = EMPTY_LISTING_FORM
): ListingFormValues {
  return {
    ...base,
    petId: Number(pet.id),
    name: pet.name ?? '',
    species: pet.type || null,
    speciesDetail: pet.speciesDetail ?? '',
    breed: isMixedBreed(pet.breed) ? '' : (pet.breed ?? ''),
    mixedBreed: isMixedBreed(pet.breed),
    sex: pet.sex === 1 || pet.sex === 2 ? pet.sex : base.sex,
    birthDate: day(pet.dateOfBirth) ?? base.birthDate,
    isBirthDateEstimated: false,
    photos: pet.photos
      .filter((p) => (p.fileUploadId ?? 0) > 0)
      .map((p) => ({
        kind: 'reused',
        src: p.src,
        fileUploadId: p.fileUploadId!,
        isSelected: p.isSelected,
      })),
  };
}

/** "About 2 years and 3 months": a birth date that many months back, marked as an estimate. */
export function birthDateFromAge(years: number, months: number, today: string): string {
  return addToDateOnly(today, { months: -(Math.max(0, years) * 12 + Math.max(0, months)) });
}

const isDogOrCat = (species: number | null) =>
  species === PetSpecies.Dog || species === PetSpecies.Cat;

export type AvailableFromRule = {
  required: boolean;
  min: string | null;
  max: string;
  reason: 'young' | 'found' | 'hold' | null;
};

/**
 * When "ready to go to a new home from" is required, and its earliest date (the later minimum
 * wins): a dog or cat younger than 56 days, from its birth date + 56 days; a stored found-animal
 * hold, from that date, whatever the situation says now; a found animal without one, from today
 * + 15 days. At most a year ahead. A foster listing keeps the 8-week rule only: the found-animal
 * hold stops a new owner, not a temporary home meanwhile (fostering.md §3.2).
 */
export function availableFromRule(
  values: Pick<ListingFormValues, 'species' | 'birthDate' | 'situation'> & {
    purpose?: number;
  },
  today: string,
  foundHoldUntil?: string | null
): AvailableFromRule {
  const mins: { date: string; reason: 'young' | 'found' | 'hold' }[] = [];
  if (isDogOrCat(values.species) && values.birthDate) {
    const ready = addToDateOnly(values.birthDate, { days: ADOPTION_MIN_HANDOVER_DAYS });
    if (ready > today) mins.push({ date: ready, reason: 'young' });
  }
  const foster = values.purpose === AdoptionListingPurpose.Foster;
  const hold = foster ? null : day(foundHoldUntil);
  if (hold) mins.push({ date: hold, reason: 'hold' });
  else if (!foster && values.situation === AdoptionSituation.FoundStray) {
    mins.push({ date: addToDateOnly(today, { days: ADOPTION_FOUND_HOLD_DAYS }), reason: 'found' });
  }
  const latest = mins.sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  return {
    required: !!latest,
    min: latest?.date ?? null,
    max: addToDateOnly(today, { days: 365 }),
    reason: latest?.reason ?? null,
  };
}

const photoKey = (photos: ListingPhotoInput[]) =>
  photos.map((p) => {
    if (p.kind === 'local') return `local:${p.uri}`;
    if (p.kind === 'kept') return `file:${p.photo.fileUploadId ?? p.photo.id}`;
    return `file:${p.fileUploadId}`;
  });

/** Whether the photo set or the cover changed (decides whether the PUT carries photos). */
export function photosChanged(values: ListingFormValues, original: AdoptionListingDto): boolean {
  const before = original.photos.map((p) => `file:${p.fileUploadId ?? p.id}`);
  const after = photoKey(values.photos);
  if (before.join('|') !== after.join('|')) return true;
  const coverBefore = original.photos.findIndex((p) => p.isSelected);
  const coverAfter = values.photos.findIndex((p) => p.isSelected);
  return coverBefore !== coverAfter;
}

const norm = (value: string | null | undefined) => (value ?? '').trim();

/**
 * Whether a change sends an Approved listing back to review (§4.5): a text, the kind of animal,
 * the birth date, the situation, or the set of photo files. The cover alone is not one.
 */
export function rereviewedFieldsChanged(
  values: ListingFormValues,
  original: AdoptionListingDto
): boolean {
  const draft = toListingDraft(values, original);
  const texts: (keyof AdoptionListingDto)[] = [
    'title',
    'name',
    'breed',
    'speciesDetail',
    'color',
    'description',
    'healthNotes',
    'city',
    'municipality',
    'adopterRequirements',
  ];
  if (
    texts.some(
      (k) => norm(draft[k as keyof typeof draft] as string) !== norm(original[k] as string)
    )
  ) {
    return true;
  }
  if (draft.species !== original.species) return true;
  if (draft.birthDate !== day(original.birthDate)) return true;
  if (draft.situation !== original.situation) return true;
  // A foster listing's details are what people offer on, so a moderator sees them again (BE-FO1).
  if (draft.fosterWeeks !== (original.fosterWeeks ?? null)) return true;
  if (draft.fosterProvides !== (original.fosterProvides ?? 0)) return true;
  if (draft.fosterMayAdopt !== (original.fosterMayAdopt ?? null)) return true;
  const files = (keys: string[]) => [...keys].sort().join('|');
  return (
    files(photoKey(values.photos)) !==
    files(original.photos.map((p) => `file:${p.fileUploadId ?? p.id}`))
  );
}

const textOrNull = (value: string) => value.trim() || null;

/** The values as the API takes them, in the given language for "Mixed breed". */
export function toListingDraft(
  values: ListingFormValues,
  original?: AdoptionListingDto,
  language: 'en' | 'sr' | 'ru' = 'en'
): AdoptionListingDraft {
  // The purpose is fixed once the listing exists; an adoption listing sends no foster details.
  const purpose = original ? (original.purpose ?? AdoptionListingPurpose.Adoption) : values.purpose;
  const foster = purpose === AdoptionListingPurpose.Foster;
  const weeks = Number.parseInt(values.fosterWeeks.trim(), 10);
  return {
    purpose,
    fosterWeeks: foster && Number.isFinite(weeks) ? weeks : null,
    fosterProvides: foster ? values.fosterProvides : 0,
    fosterMayAdopt: foster ? values.fosterMayAdopt : null,
    petId: values.petId,
    title: values.title.trim(),
    name: textOrNull(values.name),
    species: values.species ?? 0,
    speciesDetail: values.species === PetSpecies.Other ? textOrNull(values.speciesDetail) : null,
    // An edit keeps the stored "Mixed breed" in whatever language it was written, so reading
    // the listing in another language neither rewrites it nor sends it back to review.
    breed: values.mixedBreed
      ? original && isMixedBreed(original.breed)
        ? original.breed
        : translate(language, 'adoption.mixedBreedValue')
      : textOrNull(values.breed),
    sex: values.sex ?? 0,
    birthDate: values.birthDate ?? '',
    isBirthDateEstimated: values.isBirthDateEstimated,
    availableFrom: values.availableFrom,
    size: values.size,
    color: textOrNull(values.color),
    description: values.description.trim(),
    goodWithChildren: values.goodWithChildren,
    goodWithDogs: values.goodWithDogs,
    goodWithCats: values.goodWithCats,
    houseTrained: values.houseTrained,
    isVaccinated: values.isVaccinated,
    isDewormed: values.isDewormed,
    isSterilized: values.isSterilized,
    isMicrochipped: values.isMicrochipped,
    healthNotes: textOrNull(values.healthNotes),
    situation: values.situation ?? 0,
    city: values.city.trim(),
    municipality: textOrNull(values.municipality),
    adopterRequirements: textOrNull(values.adopterRequirements),
    // The box on create; the API ignores it on edit.
    confirmsAdult: original ? true : values.confirmsAdult,
    photos: values.photos,
    photosChanged: original ? photosChanged(values, original) : true,
  };
}
