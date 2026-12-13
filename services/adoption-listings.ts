import { apiJson, apiPage, apiVoid, type PagedResult } from './http';
import { uploadFilesInBatches, type UploadedFile } from './files';

/**
 * Adoption listings (Community). The screens are designed in the backend repository at
 * `docs/community/adoption-frontend.md`, against the API contract in
 * `docs/community/adoption-backend.md` §6; a mismatch with that contract is a bug here. Field
 * names and numbers are the contract's, camelCased.
 *
 * The API decides every rule: the limits mirrored below are pre-checks only, so a drift means the
 * server's own message appears on submit instead of before it (HARDCODED_VALUES.md).
 */

const PATH = '/api/adoption-listings';

// ── Enums (append-only ints, adoption-backend.md §6.1) ──────────────────────────────────────

export const AdoptionListingStatus = {
  Available: 0,
  Reserved: 1,
  Adopted: 2,
  Withdrawn: 3,
  /** A foster listing whose animal is in a temporary home (fostering.md §2.1). Not open, not public. */
  Fostered: 4,
} as const;
export type AdoptionListingStatusValue =
  (typeof AdoptionListingStatus)[keyof typeof AdoptionListingStatus];

/** What a listing asks for: a new home, or a temporary one (fostering, `fostering.md` §2.1). */
export const AdoptionListingPurpose = { Adoption: 0, Foster: 1 } as const;
export type AdoptionListingPurposeValue =
  (typeof AdoptionListingPurpose)[keyof typeof AdoptionListingPurpose];

/** What the lister provides during a foster stay (bits; none = 0). */
export const FosterProvision = { Food: 1, VetCosts: 2, Supplies: 4, Transport: 8 } as const;
export const FOSTER_PROVISIONS: readonly number[] = Object.values(FosterProvision);

/** How a foster stay ended. `Closed` is the server's (an account closure, a takedown). */
export const FosterEndOutcome = { Returned: 0, KeptByCarer: 1, Closed: 2 } as const;

/** Dogs and cats only: under 6 months, 6–24 months, 2–8 years, over 8 years. */
export const AdoptionAgeBand = { Baby: 0, Young: 1, Adult: 2, Senior: 3 } as const;
export type AdoptionAgeBandValue = (typeof AdoptionAgeBand)[keyof typeof AdoptionAgeBand];

export const AdoptionSize = { Small: 0, Medium: 1, Large: 2, ExtraLarge: 3 } as const;
export type AdoptionSizeValue = (typeof AdoptionSize)[keyof typeof AdoptionSize];

export const AdoptionSituation = {
  WithOwner: 0,
  InFoster: 1,
  FoundStray: 2,
  InShelter: 3,
} as const;
export type AdoptionSituationValue = (typeof AdoptionSituation)[keyof typeof AdoptionSituation];

/** Whose listings a search returns: the public list, the caller's own, or every listing (admins). */
export const AdoptionListingView = { Public: 0, Mine: 1, All: 2 } as const;
export type AdoptionListingViewValue =
  (typeof AdoptionListingView)[keyof typeof AdoptionListingView];

/**
 * What the server's scanner noticed on a listing (bits; admins only). `NotMicrochipped` is worked
 * out on each admin read: a dog or cat over 90 days old not marked chipped. A bit this table
 * doesn't know reads `admin.flagOther`.
 */
export const AdoptionModerationFlag = {
  SaleTerms: 1,
  ContactDetails: 2,
  ExoticSpecies: 4,
  RepeatedReleases: 8,
  NotMicrochipped: 16,
} as const;

/** Statuses of a listing that is still open (it can take or hold a request). */
export const ACTIVE_LISTING_STATUSES: readonly number[] = [
  AdoptionListingStatus.Available,
  AdoptionListingStatus.Reserved,
];

// ── Mirrored limits (pre-checks only; HARDCODED_VALUES.md) ──────────────────────────────────

export const ADOPTION_MAX_PHOTOS = 10;
export const ADOPTION_MAX_PHOTO_BYTES = 10 * 1024 * 1024;
/** One upload request stays under the API edge's 12 MB limit. */
export const ADOPTION_UPLOAD_BATCH_BYTES = 10 * 1024 * 1024;
/** The default caps; the summary's `maxOpenListings` / `maxOpenRequests` win once loaded. */
export const ADOPTION_MAX_OPEN_LISTINGS = 5;
export const ADOPTION_MAX_OPEN_REQUESTS = 5;
/** Dogs and cats go to a new home from 8 weeks. */
export const ADOPTION_MIN_HANDOVER_DAYS = 56;
/** A found animal's reclaim period, from the day it is first listed as found. */
export const ADOPTION_FOUND_HOLD_DAYS = 15;
/** "Still available?" is asked after this many days without a confirmation (BE-7). */
export const ADOPTION_CONFIRM_DUE_DAYS = 30;
/** An Available listing unconfirmed this long leaves the public list (BE-7). */
export const ADOPTION_STALE_DAYS = 45;
/** Fostering: the longest a foster listing may ask for, an offer may offer, and a stay last from its start. */
export const ADOPTION_MAX_FOSTER_WEEKS = 52;
/** Fostering: the most one extension of a stay may add, in weeks. */
export const ADOPTION_MAX_FOSTER_EXTENSION_WEEKS = 26;
/** Fostering: a stay "ends soon" this many days before its end date (notification 73, the hub count). */
export const ADOPTION_FOSTER_ENDING_SOON_DAYS = 7;
/** App only: a waiting request reads "no answer yet" after this many days. */
export const ADOPTION_REQUEST_NUDGE_DAYS = 7;
/**
 * A request left unanswered this long no longer counts toward the requester's open-request cap
 * (BE-7, `Community:Adoption:RequestLapsesAfter`); the summary's `sentOpenTowardCap` already
 * leaves it out, so this only words the card.
 */
export const ADOPTION_REQUEST_LAPSE_DAYS = 30;

// ── Read types (adoption-backend.md §6.3) ───────────────────────────────────────────────────

/** forum.md's `CommunityMemberReadDto`. Never a username, e-mail or phone. null = a closed account. */
export type AdoptionPerson = { id: number; displayName: string; avatarUrl: string | null };

export type AdoptionPhotoDto = {
  id: number;
  src: string;
  fileUploadId: number | null;
  isSelected: boolean;
  alt: string;
  name: string;
};

/** A request as the listing names it: the viewer's own (`myRequest`) or the accepted one. */
export type AdoptionRequestRef = {
  id: number;
  status: number;
  decidedAt: string | null;
  /** `acceptedRequest` only. */
  requester?: AdoptionPerson | null;
};

export type AdoptionListingDto = {
  id: number;
  listedBy: AdoptionPerson | null;
  /** Lister and admins only. */
  petId: number | null;
  title: string;
  name: string | null;
  /** Exactly one `PetSpecies` bit. */
  species: number;
  /** Set when `species` is `PetSpecies.Other`. */
  speciesDetail: string | null;
  /** "Mixed breed" is a breed value, not a flag. */
  breed: string | null;
  /** 1 Male, 2 Female, 3 Unknown. */
  sex: number;
  /** "YYYY-MM-DD" (read with `parseDateOnly`). */
  birthDate: string;
  isBirthDateEstimated: boolean;
  /** "YYYY-MM-DD": ready to go to a new home from. */
  availableFrom: string | null;
  /** "YYYY-MM-DD"; lister and admins only: the earliest `availableFrom` the form may send. */
  foundHoldUntil: string | null;
  /** Worked out by the server; dogs and cats only. */
  ageBand: number | null;
  size: number | null;
  color: string | null;
  description: string;
  /** null = not tested. */
  goodWithChildren: boolean | null;
  goodWithDogs: boolean | null;
  goodWithCats: boolean | null;
  houseTrained: boolean | null;
  /** null = unknown. */
  isVaccinated: boolean | null;
  isDewormed: boolean | null;
  isSterilized: boolean | null;
  isMicrochipped: boolean | null;
  healthNotes: string | null;
  situation: number;
  city: string;
  municipality: string | null;
  adopterRequirements: string | null;
  /** Fostering (BE-FO1): what the listing asks for; set on create, never changed. */
  purpose: number;
  /** A foster listing: for about how many weeks the animal needs a home (1–52); null otherwise. */
  fosterWeeks: number | null;
  /** A foster listing: `FosterProvision` bits; 0 otherwise. */
  fosterProvides: number;
  /** A foster listing: whether the carer may keep the animal at the end; null otherwise. */
  fosterMayAdopt: boolean | null;
  /** Lister and admins: the end date ("YYYY-MM-DD") of the stay in progress, while Fostered. */
  stayUntil?: string | null;
  photos: AdoptionPhotoDto[];
  /** The cover photo. */
  photoUrl: string | null;
  /** `ApprovalStatus` (services/service-providers). */
  approvalStatus: number;
  /** Lister and admins only. */
  declineReason: string | null;
  /** Admins only; `AdoptionModerationFlag` bits. */
  moderationFlags: number | null;
  /** Admins only: the admin who created it for the member. */
  createdByAdminUserId: number | null;
  status: number;
  /** Moderators took it down: Declined, and Withdrawn unless it was Adopted. Final. */
  takenDown: boolean;
  takenDownAt: string | null;
  /** UTC instant, set while Reserved. */
  reservedAt: string | null;
  /** UTC instant: Adopted and Withdrawn. */
  closedAt: string | null;
  /** UTC instant; lister and admins only. */
  lastConfirmedAt: string | null;
  /**
   * BE-7, lister and admins only (null for everyone else): when an Available listing leaves the
   * public list unless it is confirmed (null once it isn't Available), and whether it already has.
   * The server's word on freshness, which `isStale` prefers to its own day count.
   */
  confirmBy?: string | null;
  isUnconfirmed?: boolean | null;
  /** Approved, Available and not taken down (from BE-7 also confirmed within 45 days). */
  acceptsRequests: boolean;
  isMine: boolean;
  /** Lister and admins only. */
  openRequestCount: number | null;
  pendingRequestCount: number | null;
  /** The viewer's latest request on it; null for guests and the lister. */
  myRequest: AdoptionRequestRef | null;
  /** Lister and admins: the Accepted or Completed request ("Mark as adopted" completes it). */
  acceptedRequest: AdoptionRequestRef | null;
  /** Admins only. */
  acceptCount: number | null;
  releaseCount: number | null;
  createdAt: string;
  updatedAt: string;
};

/** Every count the app shows, and the caller's caps (null = no cap). Adoption-backend.md §6.8. */
export type AdoptionSummaryDto = {
  activeListings: number;
  listingsInReview: number;
  listingsDeclined: number;
  receivedPending: number;
  sentOpen: number;
  sentAccepted: number;
  /** Admins only: pending open listings to decide. */
  awaitingModeration: number | null;
  /** What the request cap counts (from BE-7, lapsed Pending requests left out). */
  sentOpenTowardCap: number;
  maxOpenListings: number | null;
  maxOpenRequests: number | null;
  /** Fostering (BE-FO1): the caller's stays in progress as carer and as lister. */
  fosteringNow?: number;
  fosteredOut?: number;
  /** Stays on either side ending within 7 days, or already past their end date. */
  staysEndingSoon?: number;
};

// ── Write types (adoption-backend.md §6.2) ──────────────────────────────────────────────────

export type AdoptionListingPhotoWrite = {
  id: number;
  src: string;
  fileUploadId: number;
  isSelected: boolean;
  alt: string;
  name: string;
};

/**
 * The listing body on create and update (the id rides in the URL only). Never sent: the owner (bound
 * from the session), `ageBand`, approval and moderation fields, statuses, dates the server sets
 * (`foundHoldUntil` among them), counts and per-viewer fields.
 */
export type AdoptionListingWrite = {
  petId: number | null;
  title: string;
  name: string | null;
  species: number;
  speciesDetail: string | null;
  breed: string | null;
  sex: number;
  birthDate: string;
  isBirthDateEstimated: boolean;
  availableFrom: string | null;
  size: number | null;
  color: string | null;
  description: string;
  goodWithChildren: boolean | null;
  goodWithDogs: boolean | null;
  goodWithCats: boolean | null;
  houseTrained: boolean | null;
  isVaccinated: boolean | null;
  isDewormed: boolean | null;
  isSterilized: boolean | null;
  isMicrochipped: boolean | null;
  healthNotes: string | null;
  situation: number;
  city: string;
  municipality: string | null;
  adopterRequirements: string | null;
  /** Fostering: chosen on create; the stored one on update (the server refuses a change). */
  purpose: number;
  /** Foster listings only (null, null and 0 on an adoption listing, as the server requires). */
  fosterWeeks: number | null;
  fosterProvides: number;
  fosterMayAdopt: boolean | null;
  /** The box on create; true on edit (the server ignores false there). */
  confirmsAdult: boolean;
  /** The full set; [] on an update whose photos did not change. */
  photos: AdoptionListingPhotoWrite[];
};

/**
 * A photo as the form holds it: picked on this device (uploaded at submit), already on this
 * listing, or one of the caller's earlier files (a pet's photo, an earlier listing's).
 */
export type ListingPhotoInput =
  | { kind: 'local'; uri: string; fileName?: string; sizeBytes?: number; isSelected: boolean }
  | { kind: 'kept'; photo: AdoptionPhotoDto; isSelected: boolean }
  | { kind: 'reused'; src: string; fileUploadId: number; isSelected: boolean };

export type AdoptionListingDraft = Omit<AdoptionListingWrite, 'photos'> & {
  photos: ListingPhotoInput[];
  /** false on an update whose photo set and cover did not change: the PUT then sends photos: []. */
  photosChanged: boolean;
};

// ── Reads ───────────────────────────────────────────────────────────────────────────────────

export type AdoptionListingQuery = {
  /** Omitted = Public. */
  view?: AdoptionListingViewValue;
  /** A `PetSpecies` mask: matches any bit. */
  species?: number;
  sex?: number;
  /** One band, sent as the repeated `AgeBands` key; dogs and cats only. */
  ageBand?: number;
  /** One size, sent as the repeated `Sizes` key. */
  size?: number;
  city?: string;
  status?: number;
  isOpen?: boolean;
  approvalStatus?: number;
  flagged?: boolean;
  /** `SubmissionOrder`; a missing one is oldest first, so lists pass NewestFirst. */
  order?: number;
  /**
   * `AdoptionListingPurpose`. On the public view a missing one means Adoption (the server's rule,
   * so older builds never list a foster listing); on Mine and All it means both.
   */
  purpose?: number;
  /** Foster listings needing a home for at most this many weeks; sent only with the Foster purpose. */
  maxFosterWeeks?: number;
  page?: number;
  perPage?: number;
};

const listingQuery = (q: AdoptionListingQuery) => ({
  View: q.view,
  Species: q.species || undefined,
  Sex: q.sex || undefined,
  AgeBands: q.ageBand != null ? [q.ageBand] : undefined,
  Sizes: q.size != null ? [q.size] : undefined,
  City: q.city?.trim(),
  Status: q.status,
  IsOpen: q.isOpen,
  ApprovalStatus: q.approvalStatus,
  Flagged: q.flagged,
  Order: q.order,
  Purpose: q.purpose,
  MaxFosterWeeks: q.purpose === AdoptionListingPurpose.Foster ? q.maxFosterWeeks : undefined,
  Page: q.page ?? 1,
  PerPage: q.perPage ?? 20,
});

export function getAdoptionListingsPage(
  q: AdoptionListingQuery
): Promise<PagedResult<AdoptionListingDto>> {
  return apiPage<AdoptionListingDto>(PATH, {
    query: listingQuery(q),
    fallback: 'Failed to load adoption listings.',
    context: 'getAdoptionListingsPage',
  });
}

/** How many listings a query matches (the admin queue's tab badges). */
export async function countAdoptionListings(q: AdoptionListingQuery): Promise<number> {
  const page = await apiPage<AdoptionListingDto>(PATH, {
    query: { ...listingQuery(q), Page: 1, PerPage: 1 },
    fallback: 'Failed to count adoption listings.',
    context: 'countAdoptionListings',
  });
  return page.totalItems;
}

export function getAdoptionListing(id: number): Promise<AdoptionListingDto> {
  return apiJson<AdoptionListingDto>(`${PATH}/${id}`, {
    fallback: 'Failed to load the adoption listing.',
    context: 'getAdoptionListing',
  });
}

/** The caller's counts and caps (signed in with a user row). */
export function getAdoptionSummary(): Promise<AdoptionSummaryDto> {
  return apiJson<AdoptionSummaryDto>(`${PATH}/summary`, {
    fallback: 'Failed to load adoption counts.',
    context: 'getAdoptionSummary',
  });
}

// ── Writes ──────────────────────────────────────────────────────────────────────────────────

/**
 * The photos a write sends: `local` ones uploaded first (in batches under the edge's limit),
 * `kept` ones with their own row, `reused` files as new rows. Exactly one is the cover: the first
 * one marked, else the first photo.
 */
async function photosForWrite(photos: ListingPhotoInput[]): Promise<AdoptionListingPhotoWrite[]> {
  const local = photos.filter(
    (p): p is Extract<ListingPhotoInput, { kind: 'local' }> => p.kind === 'local'
  );
  const uploaded: UploadedFile[] =
    local.length > 0
      ? await uploadFilesInBatches(
          local.map((p) => ({ uri: p.uri, fileName: p.fileName, sizeBytes: p.sizeBytes })),
          ADOPTION_UPLOAD_BATCH_BYTES
        )
      : [];

  let next = 0;
  const rows = photos.map((photo): AdoptionListingPhotoWrite => {
    if (photo.kind === 'local') {
      const file = uploaded[next++];
      return {
        id: 0,
        src: file.src,
        fileUploadId: Number(file.id),
        isSelected: photo.isSelected,
        alt: '',
        name: file.originalName ?? '',
      };
    }
    if (photo.kind === 'kept') {
      return {
        id: photo.photo.id,
        src: photo.photo.src,
        fileUploadId: photo.photo.fileUploadId ?? 0,
        isSelected: photo.isSelected,
        alt: photo.photo.alt ?? '',
        name: photo.photo.name ?? '',
      };
    }
    return {
      id: 0,
      src: photo.src,
      fileUploadId: photo.fileUploadId,
      isSelected: photo.isSelected,
      alt: '',
      name: '',
    };
  });

  const cover = Math.max(
    0,
    rows.findIndex((r) => r.isSelected)
  );
  return rows.map((r, i) => ({ ...r, isSelected: i === cover }));
}

const writeBody = (
  draft: AdoptionListingDraft,
  photos: AdoptionListingPhotoWrite[]
): AdoptionListingWrite => {
  const { photos: _input, photosChanged: _changed, ...fields } = draft;
  return { ...fields, photos };
};

/** Uploads the picked photos, then creates the listing (it starts in review). */
export async function createAdoptionListing(
  draft: AdoptionListingDraft
): Promise<AdoptionListingDto> {
  const photos = await photosForWrite(draft.photos);
  return apiJson<AdoptionListingDto>(PATH, {
    method: 'POST',
    body: writeBody(draft, photos),
    fallback: 'Failed to save the adoption listing.',
    context: 'createAdoptionListing',
  });
}

/**
 * Saves an edit. An unchanged photo set and cover go as `photos: []`, so a typo fix never
 * re-uploads and isn't a change for re-review.
 */
export async function updateAdoptionListing(
  id: number,
  draft: AdoptionListingDraft
): Promise<AdoptionListingDto> {
  const photos = draft.photosChanged ? await photosForWrite(draft.photos) : [];
  return apiJson<AdoptionListingDto>(`${PATH}/${id}`, {
    method: 'PUT',
    body: writeBody(draft, photos),
    fallback: 'Failed to save the adoption listing.',
    context: 'updateAdoptionListing',
  });
}

/** Takes the listing off the list; its open requests close. */
export function withdrawAdoptionListing(id: number): Promise<AdoptionListingDto> {
  return apiJson<AdoptionListingDto>(`${PATH}/${id}/withdraw`, {
    method: 'POST',
    body: {},
    fallback: 'Failed to withdraw the listing.',
    context: 'withdrawAdoptionListing',
  });
}

/** "Still available" (BE-7): keeps an Available listing in the public list. */
export function confirmAdoptionListing(id: number): Promise<AdoptionListingDto> {
  return apiJson<AdoptionListingDto>(`${PATH}/${id}/confirm`, {
    method: 'POST',
    body: {},
    fallback: 'Failed to confirm the listing.',
    context: 'confirmAdoptionListing',
  });
}

/** Removes a listing for good, with its photos (not Adopted, no open request, not taken down). */
export async function deleteAdoptionListing(id: number): Promise<void> {
  await apiVoid(`${PATH}/${id}`, {
    method: 'DELETE',
    fallback: 'Failed to delete the listing.',
    context: 'deleteAdoptionListing',
  });
}
