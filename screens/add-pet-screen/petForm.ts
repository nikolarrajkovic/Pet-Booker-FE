import type { PetResponse } from '../../services/pets';
import type { AdoptionListingDto } from '../../services/adoption-listings';
import { resolveImageUrl } from '../../services/service-providers';

/**
 * What the pet form starts from when it edits a pet: the stored values, held the way the form's
 * fields hold them (weight and height as text, the type and sex as their enum numbers).
 */
export type PetFormValues = {
  id: string;
  name: string;
  petTypeNum?: number;
  /** What an Other animal is; empty for any other species. */
  speciesDetail?: string;
  sexNum?: number;
  breed: string;
  dateOfBirth?: string;
  weight: string;
  height: string;
  dietaryNotes?: string;
  favoriteFood?: string;
  additionalNotes?: string;
  /** The profile photo, used only when the pet has no gallery. */
  image: string | null;
  photos?: PetResponse['photos'];
};

/**
 * A pet as the API returns it → the form's starting values. One mapping for both ways into Edit
 * Pet: My Pets hands it over in memory, and `/pets/{id}/edit` loads the pet and maps it here.
 */
export function toPetFormValues(pet: PetResponse): PetFormValues {
  return {
    id: String(pet.id),
    name: pet.name ?? '',
    petTypeNum: pet.type,
    speciesDetail: pet.speciesDetail ?? '',
    sexNum: pet.sex,
    breed: pet.breed ?? '',
    dateOfBirth: pet.dateOfBirth ?? undefined,
    weight: pet.weightKg ? String(pet.weightKg) : '',
    height: pet.heightCm ? String(pet.heightCm) : '',
    dietaryNotes: pet.dietaryNotes ?? '',
    favoriteFood: pet.favoriteFood ?? '',
    additionalNotes: pet.additionalNotes ?? '',
    image: resolveImageUrl(pet.photoUrl) || null,
    photos: pet.photos,
  };
}

/**
 * "Add {name} to My Pets" after an adoption (backend `docs/community/adoption-frontend.md` §6.2):
 * a new pet filled in from the listing, its name, kind, breed, sex and date of birth. No photos
 * (the listing's stay with the giver) and no id, so the form saves a new pet. An unknown sex is
 * left for the adopter to choose.
 */
export function petFormSeedFromListing(dto: AdoptionListingDto): PetFormValues {
  return {
    id: '',
    name: dto.name?.trim() ?? '',
    petTypeNum: dto.species,
    speciesDetail: dto.speciesDetail ?? '',
    sexNum: dto.sex === 1 || dto.sex === 2 ? dto.sex : undefined,
    breed: dto.breed?.trim() ?? '',
    dateOfBirth: dto.birthDate || undefined,
    weight: '',
    height: '',
    image: null,
  };
}
