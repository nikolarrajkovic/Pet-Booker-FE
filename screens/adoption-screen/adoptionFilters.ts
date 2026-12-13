import { PetSpecies, isOfferedSpecies } from '../../services/pets';
import {
  AdoptionListingPurpose,
  AdoptionListingStatus,
  type AdoptionListingQuery,
} from '../../services/adoption-listings';

/**
 * The adoption list's filters (backend `docs/community/adoption-frontend.md` §6.3.1). **Every
 * filter is the server's**: the list pages itself as the reader scrolls, so a filter applied to the
 * rows already loaded would describe a subset, not the search.
 */
export type AdoptionFilterValues = {
  /** Species bits, OR-ed into the `Species` mask; empty = any. */
  species: number[];
  sex: number | null;
  /** One age band; offered only for dogs and cats (with no species chosen, or Dog or Cat among them). */
  ageBand: number | null;
  size: number | null;
  city: string;
  /** "Available now only": `Status=0` (otherwise Reserved ones show too). */
  availableOnly: boolean;
  /** Foster tab only (fostering.md §5.2): "How long can you help?", in weeks; null = any. */
  maxFosterWeeks: number | null;
};

/** The "How long can you help?" choices, in weeks (fostering.md §5.2). */
export const FOSTER_WEEK_FILTERS: readonly number[] = [4, 12, 26];

/** Which list a tab shows: `?purpose=foster` is the Foster tab, anything else the Adopt tab. */
export type AdoptionListTab = 'adopt' | 'foster';
export const purposeOfTab = (tab: AdoptionListTab) =>
  tab === 'foster' ? AdoptionListingPurpose.Foster : AdoptionListingPurpose.Adoption;
export const tabOfParam = (param: unknown): AdoptionListTab =>
  param === 'foster' ? 'foster' : 'adopt';

export const EMPTY_ADOPTION_FILTERS: AdoptionFilterValues = {
  species: [],
  sex: null,
  ageBand: null,
  size: null,
  city: '',
  availableOnly: false,
  maxFosterWeeks: null,
};

/** The species the filter offers, in the app's order (every offered one, Other included). */
export const ADOPTION_FILTER_SPECIES: readonly number[] = [
  PetSpecies.Dog,
  PetSpecies.Cat,
  PetSpecies.Parrot,
  PetSpecies.Turtle,
  PetSpecies.Fish,
  PetSpecies.Snake,
  PetSpecies.Other,
].filter(isOfferedSpecies);

/** Whether the age filter applies: it matches dogs and cats only. */
export function showsAgeFilter(species: readonly number[]): boolean {
  return (
    species.length === 0 || species.includes(PetSpecies.Dog) || species.includes(PetSpecies.Cat)
  );
}

/** A species change that leaves no dog or cat drops the age band, which would match nothing. */
export function withSpecies(values: AdoptionFilterValues, species: number[]): AdoptionFilterValues {
  return { ...values, species, ageBand: showsAgeFilter(species) ? values.ageBand : null };
}

/**
 * How many filters are on (the "Filters (n)" button). The weeks filter counts on the Foster tab
 * only, where it applies.
 */
export function activeAdoptionFilterCount(
  values: AdoptionFilterValues,
  tab: AdoptionListTab = 'adopt'
): number {
  return [
    values.species.length > 0,
    values.sex != null,
    values.ageBand != null,
    values.size != null,
    values.city.trim().length > 0,
    values.availableOnly,
    tab === 'foster' && values.maxFosterWeeks != null,
  ].filter(Boolean).length;
}

/**
 * The filters as the listing search's query (the public view; the list adds the order and page).
 * The purpose is always sent, so the Adopt tab is the adoption list on purpose, not by the server's
 * default.
 */
export function toListingQuery(
  values: AdoptionFilterValues,
  tab: AdoptionListTab = 'adopt'
): AdoptionListingQuery {
  return {
    species: values.species.reduce((mask, bit) => mask | bit, 0) || undefined,
    sex: values.sex ?? undefined,
    ageBand: showsAgeFilter(values.species) ? (values.ageBand ?? undefined) : undefined,
    size: values.size ?? undefined,
    city: values.city.trim() || undefined,
    status: values.availableOnly ? AdoptionListingStatus.Available : undefined,
    purpose: purposeOfTab(tab),
    maxFosterWeeks: tab === 'foster' ? (values.maxFosterWeeks ?? undefined) : undefined,
  };
}
