import { apiJson, apiPage, apiVoid, type PagedResult } from './http';

/**
 * The giving pledge (Community, FE-G1): PetBooker gives a share of what it earns to the care of
 * animals without a home, and shows what it really gave. Designed in the backend repository at
 * `docs/community/fostering.md` §4 and its "Changes in BE-G1" table, which is the contract here.
 *
 * Members pay nothing and no money moves between members. The server decides whether the pledge is
 * shown at all (`shown`): until the owner has switched it on with a percentage, the public read
 * says nothing, and the app shows nothing (no card, an empty page).
 */

const PUBLIC_PATH = '/api/community/giving';
const LEDGER_PATH = '/api/community-giving-entries';

/** What a gift paid for (`CommunityGivingPurpose`; labels are `enums.communityGivingPurpose`). */
export const CommunityGivingPurpose = {
  VetCare: 0,
  Food: 1,
  Grooming: 2,
  Shelter: 3,
  Other: 4,
} as const;
export type CommunityGivingPurposeValue =
  (typeof CommunityGivingPurpose)[keyof typeof CommunityGivingPurpose];
export const GIVING_PURPOSES: readonly CommunityGivingPurposeValue[] = [0, 1, 2, 3, 4];

/** Mirrors of the server's rules (pre-checks only; HARDCODED_VALUES.md). */
export const GIVING_ORGANISATION_MAX_LENGTH = 200;
export const GIVING_NOTE_MAX_LENGTH = 500;
export const GIVING_MAX_AMOUNT_RSD = 100_000_000;

// ── The public read ──────────────────────────────────────────────────────────────────────────

export type CommunityGivingPurposeTotal = {
  purpose: number;
  total: number;
  count: number;
};

export type CommunityGivingPublicEntry = {
  id: number;
  /** "YYYY-MM-DD". */
  givenOn: string;
  organisationName: string;
  amount: number;
  purpose: number;
  note: string | null;
};

/** `GET /api/community/giving`: amounts in `currency`, the reader's display currency. */
export type CommunityGivingDto = {
  shown: boolean;
  /** The owner's percentage; null while not shown. */
  percentOfRevenue: number | null;
  /** "YYYY-MM-DD", when the owner set it. */
  since: string | null;
  totalGiven: number;
  entryCount: number;
  currency: string;
  /** Largest first; only purposes with entries. */
  byPurpose: CommunityGivingPurposeTotal[];
  /** The newest gifts, newest first. */
  latest: CommunityGivingPublicEntry[];
};

/** The pledge and what was given; public, guests included. */
export function getCommunityGiving(): Promise<CommunityGivingDto> {
  return apiJson<CommunityGivingDto>(PUBLIC_PATH, {
    fallback: 'Failed to load what PetBooker gave.',
    context: 'getCommunityGiving',
  });
}

// ── The ledger (admins) ──────────────────────────────────────────────────────────────────────

/** A ledger entry as the admin screen reads it; the amount stays in RSD. */
export type CommunityGivingEntryDto = {
  id: number;
  givenOn: string;
  organisationName: string;
  amountRsd: number;
  purpose: number;
  note: string | null;
  createdByUserId: number | null;
  createdAt: string;
  updatedAt: string;
};

export type CommunityGivingEntryWrite = {
  /** "YYYY-MM-DD". */
  givenOn: string;
  organisationName: string;
  amountRsd: number;
  purpose: number;
  note: string | null;
};

export function getCommunityGivingEntriesPage(
  page: number,
  perPage = 20
): Promise<PagedResult<CommunityGivingEntryDto>> {
  return apiPage<CommunityGivingEntryDto>(LEDGER_PATH, {
    query: { Page: page, PerPage: perPage },
    fallback: 'Failed to load the giving ledger.',
    context: 'getCommunityGivingEntriesPage',
  });
}

/** Trims the texts and sends a blank note as none, as the server stores them. */
const toBody = (entry: CommunityGivingEntryWrite) => ({
  givenOn: entry.givenOn,
  organisationName: entry.organisationName.trim(),
  amountRsd: entry.amountRsd,
  purpose: entry.purpose,
  note: entry.note?.trim() ? entry.note.trim() : null,
});

export function createCommunityGivingEntry(
  entry: CommunityGivingEntryWrite
): Promise<CommunityGivingEntryDto> {
  return apiJson<CommunityGivingEntryDto>(LEDGER_PATH, {
    method: 'POST',
    body: toBody(entry),
    fallback: 'Failed to record the gift.',
    context: 'createCommunityGivingEntry',
  });
}

export function updateCommunityGivingEntry(
  id: number,
  entry: CommunityGivingEntryWrite
): Promise<CommunityGivingEntryDto> {
  return apiJson<CommunityGivingEntryDto>(`${LEDGER_PATH}/${id}`, {
    method: 'PUT',
    body: { id, ...toBody(entry) },
    fallback: 'Failed to save the gift.',
    context: 'updateCommunityGivingEntry',
  });
}

/** Removes a mistaken entry (soft on the server). */
export function deleteCommunityGivingEntry(id: number): Promise<void> {
  return apiVoid(`${LEDGER_PATH}/${id}`, {
    method: 'DELETE',
    fallback: 'Failed to remove the gift.',
    context: 'deleteCommunityGivingEntry',
  });
}
