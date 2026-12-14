import type { TranslationKey } from '../../i18n';
import { containsContactDetails } from './adoptionFormat';
import { contactValue, isPhoneOrEmail } from './contactChoice';
import { ADOPTION_MAX_FOSTER_WEEKS } from '../../services/adoption-listings';
import {
  parseHours,
  parseWeeks,
  type RequestFormOptions,
  type RequestFormValues,
} from './requestForm';

export type RequestField =
  | 'message'
  | 'city'
  | 'housingType'
  | 'yardType'
  | 'isRenting'
  | 'landlordAllowsPets'
  | 'hasChildren'
  | 'hasOtherPets'
  | 'otherPetsDetails'
  | 'experience'
  | 'hoursAlone'
  | 'fosterWeeks'
  | 'contact'
  | 'confirmsAdult'
  | 'acceptsAgreement';

export const REQUEST_MESSAGE_MIN = 20;
export const REQUEST_MESSAGE_MAX = 2000;
export const REQUEST_CITY_MAX = 100;
export const REQUEST_OTHER_PETS_MAX = 500;
export const REQUEST_EXPERIENCE_MAX = 1000;
export const REQUEST_CONTACT_MAX = 100;

/**
 * The request form's rules (backend `docs/community/adoption-frontend.md` §4.4), mirroring the
 * server's validator, plus the soft check that keeps contact details out of the texts until the
 * giver accepts. A foster offer (`fostering.md` §5.2) adds the weeks (1–52) and never asks for the
 * agreement's consent. Pure; each field gets the first rule it breaks.
 */
export function validateRequest(
  values: RequestFormValues,
  options: RequestFormOptions
): Partial<Record<RequestField, TranslationKey>> {
  const foster = options.foster === true;
  const errors: Partial<Record<RequestField, TranslationKey>> = {};
  const message = values.message.trim();

  if (message.length < REQUEST_MESSAGE_MIN || message.length > REQUEST_MESSAGE_MAX) {
    errors.message = 'adoption.errMessage';
  } else if (containsContactDetails(message)) {
    errors.message = 'adoption.errContactInText';
  }
  if (!values.city.trim()) errors.city = 'adoption.errYourCity';
  if (values.housingType == null) errors.housingType = 'adoption.errHousing';
  if (values.yardType == null) errors.yardType = 'adoption.errYard';
  if (values.isRenting == null) errors.isRenting = 'adoption.errRenting';
  if (values.isRenting === true && values.landlordAllowsPets == null) {
    errors.landlordAllowsPets = 'adoption.errLandlord';
  }
  if (values.hasChildren == null) errors.hasChildren = 'adoption.errChildren';
  if (values.hasOtherPets == null) {
    errors.hasOtherPets = 'adoption.errOtherPets';
  } else if (values.hasOtherPets) {
    if (!values.otherPetsDetails.trim()) errors.otherPetsDetails = 'adoption.errOtherPetsDetails';
    else if (containsContactDetails(values.otherPetsDetails)) {
      errors.otherPetsDetails = 'adoption.errContactInText';
    }
  }
  if (containsContactDetails(values.experience)) errors.experience = 'adoption.errContactInText';

  const hours = parseHours(values.hoursAlone);
  if (!Number.isFinite(hours) || hours < 0 || hours > 24) errors.hoursAlone = 'adoption.errHours';
  if (foster) {
    const weeks = parseWeeks(values.fosterWeeks);
    if (!Number.isFinite(weeks) || weeks < 1 || weeks > ADOPTION_MAX_FOSTER_WEEKS) {
      errors.fosterWeeks = 'adoption.errFosterWeeksOffered';
    }
  }

  if (values.contact.kind == null) {
    errors.contact = 'adoption.errContactChoose';
  } else {
    const contact = contactValue(values.contact, options.user);
    if (contact.length > REQUEST_CONTACT_MAX || !isPhoneOrEmail(contact)) {
      errors.contact = 'adoption.errContactFormat';
    }
  }
  if (!values.confirmsAdult) errors.confirmsAdult = 'adoption.errAdult';
  if (!foster && options.consentShown && !values.acceptsAgreement) {
    errors.acceptsAgreement = 'agreement.consentError';
  }
  return errors;
}
