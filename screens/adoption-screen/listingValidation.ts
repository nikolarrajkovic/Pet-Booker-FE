import type { TranslationKey } from '../../i18n';
import { PetSpecies } from '../../services/pets';
import {
  ADOPTION_MAX_FOSTER_WEEKS,
  ADOPTION_MAX_PHOTOS,
  ADOPTION_MAX_PHOTO_BYTES,
} from '../../services/adoption-listings';
import { uploadSizeOf } from '../../services/files';
import { addToDateOnly } from '../pet-health-record-form-screen/healthDates';
import { availableFromRule, isFosterValues, type ListingFormValues } from './listingForm';

export type ListingField =
  | 'photos'
  | 'title'
  | 'species'
  | 'speciesDetail'
  | 'sex'
  | 'birthDate'
  | 'availableFrom'
  | 'size'
  | 'description'
  | 'situation'
  | 'city'
  | 'confirmsAdult'
  | 'fosterWeeks'
  | 'fosterMayAdopt';

export type ListingErrors = Partial<Record<ListingField, TranslationKey>>;

/**
 * The listing form's checks, the API's rules where the app can see them (backend
 * `docs/community/adoption-backend.md` §4.4; frontend design §4.4). The API stays the judge.
 */
export function validateListing(
  values: ListingFormValues,
  options: { today: string; isCreate: boolean; foundHoldUntil?: string | null }
): ListingErrors {
  const errors: ListingErrors = {};
  const { today } = options;

  if (values.photos.length === 0) errors.photos = 'adoption.errPhotos';
  else if (values.photos.length > ADOPTION_MAX_PHOTOS) errors.photos = 'adoption.errPhotosMax';
  else if (
    values.photos.some(
      (p) =>
        p.kind === 'local' &&
        (uploadSizeOf({ uri: p.uri, sizeBytes: p.sizeBytes }) ?? 0) > ADOPTION_MAX_PHOTO_BYTES
    )
  ) {
    errors.photos = 'adoption.photoTooBig';
  }

  const title = values.title.trim();
  if (title.length < 5 || title.length > 100) errors.title = 'adoption.errTitle';

  if (!values.species) errors.species = 'adoption.errSpecies';
  else if (values.species === PetSpecies.Other && !values.speciesDetail.trim()) {
    errors.speciesDetail = 'adoption.errSpeciesDetail';
  }

  if (!values.sex) errors.sex = 'adoption.errSex';

  if (!values.birthDate) errors.birthDate = 'adoption.errBirthDate';
  else if (values.birthDate > today || values.birthDate < addToDateOnly(today, { years: -80 })) {
    errors.birthDate = 'adoption.errBirthDateRange';
  }

  const rule = availableFromRule(values, today, options.foundHoldUntil);
  if (values.availableFrom && values.availableFrom > rule.max) {
    errors.availableFrom = 'adoption.errAvailableFromFar';
  } else if (rule.required && (!values.availableFrom || values.availableFrom < (rule.min ?? ''))) {
    errors.availableFrom =
      rule.reason === 'young' ? 'adoption.errAvailableFromYoung' : 'adoption.errAvailableFromFound';
  }

  if (values.species === PetSpecies.Dog && values.size == null) errors.size = 'adoption.errSize';

  const description = values.description.trim();
  if (description.length < 30 || description.length > 4000) {
    errors.description = 'adoption.errDescription';
  }

  if (values.situation == null) errors.situation = 'adoption.errSituation';
  if (!values.city.trim()) errors.city = 'adoption.errCity';
  if (options.isCreate && !values.confirmsAdult) errors.confirmsAdult = 'adoption.errAdult';

  // A foster listing's details (fostering.md §3.4).
  if (isFosterValues(values)) {
    const raw = values.fosterWeeks.trim();
    const weeks = Number(raw);
    if (!/^\d+$/.test(raw) || weeks < 1 || weeks > ADOPTION_MAX_FOSTER_WEEKS) {
      errors.fosterWeeks = 'adoption.errFosterWeeks';
    }
    if (values.fosterMayAdopt == null) errors.fosterMayAdopt = 'adoption.errFosterMayAdopt';
  }

  return errors;
}
