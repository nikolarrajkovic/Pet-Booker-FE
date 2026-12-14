import type { CreateAdoptionRequestWrite } from '../../services/adoption-requests';
import { EMPTY_CONTACT, contactValue, type ContactChoice, type ContactUser } from './contactChoice';

/**
 * The adoption request form as it holds its values (backend `docs/community/adoption-frontend.md`
 * §2.4): text as strings, the yes/no questions as `boolean | null` (null = not answered yet),
 * hours alone as typed.
 */
export type RequestFormValues = {
  message: string;
  city: string;
  housingType: number | null;
  yardType: number | null;
  isRenting: boolean | null;
  landlordAllowsPets: boolean | null;
  hasChildren: boolean | null;
  hasOtherPets: boolean | null;
  otherPetsDetails: string;
  experience: string;
  hoursAlone: string;
  /** A foster listing's offer: for how many weeks, as typed. */
  fosterWeeks: string;
  contact: ContactChoice;
  confirmsAdult: boolean;
  acceptsAgreement: boolean;
};

export const EMPTY_REQUEST_FORM: RequestFormValues = {
  message: '',
  city: '',
  housingType: null,
  yardType: null,
  isRenting: null,
  landlordAllowsPets: null,
  hasChildren: null,
  hasOtherPets: null,
  otherPetsDetails: '',
  experience: '',
  hoursAlone: '',
  fosterWeeks: '',
  contact: EMPTY_CONTACT,
  confirmsAdult: false,
  acceptsAgreement: false,
};

/** The member's own record seeds the city; nothing else is prefilled. */
export function requestFormFromUser(
  user: { address?: { city?: string | null } | null } | null | undefined
): RequestFormValues {
  return { ...EMPTY_REQUEST_FORM, city: user?.address?.city?.trim() ?? '' };
}

/** "3" → 3; anything else → NaN (the validator says so before this is sent). */
export function parseHours(text: string): number {
  const value = text.trim();
  return /^\d{1,2}$/.test(value) ? Number(value) : Number.NaN;
}

/** "6" → 6; anything else → NaN (the validator says so before this is sent). */
export function parseWeeks(text: string): number {
  const value = text.trim();
  return /^\d{1,2}$/.test(value) ? Number(value) : Number.NaN;
}

/** How the form is shown: the agreement's consent, the member's own contacts, the purpose. */
export type RequestFormOptions = {
  consentShown: boolean;
  user: ContactUser;
  /** An offer of a temporary home (fostering): the weeks question, and no agreement consent. */
  foster?: boolean;
};

/**
 * The values → `POST /api/adoption-requests`. Text is trimmed and an empty optional text goes as
 * null; the landlord's answer only while renting, the other pets' details only with other pets;
 * `acceptsAgreement` only while the consent box is shown (never on a foster offer, where no
 * agreement exists); the weeks only on a foster offer.
 */
export function toRequestWrite(
  values: RequestFormValues,
  listingId: number,
  options: RequestFormOptions
): CreateAdoptionRequestWrite {
  const foster = options.foster === true;
  const renting = values.isRenting === true;
  const otherPets = values.hasOtherPets === true;
  return {
    adoptionListingId: listingId,
    message: values.message.trim(),
    city: values.city.trim(),
    housingType: values.housingType ?? 0,
    yardType: values.yardType ?? 0,
    isRenting: renting,
    landlordAllowsPets: renting ? values.landlordAllowsPets : null,
    hasChildren: values.hasChildren === true,
    hasOtherPets: otherPets,
    otherPetsDetails: otherPets ? values.otherPetsDetails.trim() || null : null,
    experience: values.experience.trim() || null,
    hoursAlonePerDay: parseHours(values.hoursAlone),
    fosterWeeksOffered: foster ? parseWeeks(values.fosterWeeks) : null,
    requesterContact: contactValue(values.contact, options.user),
    confirmsAdult: values.confirmsAdult,
    acceptsAgreement: !foster && options.consentShown ? values.acceptsAgreement : false,
  };
}
