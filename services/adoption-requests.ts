import { apiJson, apiPage, type PagedResult } from './http';
import type { AdoptionPerson } from './adoption-listings';

/**
 * Adoption requests (Community): someone asks to adopt a listed animal, the lister answers, and
 * each side's contact is revealed to the other only once the request is accepted. Designed in the
 * backend repository at `docs/community/adoption-frontend.md`, against the API contract in
 * `docs/community/adoption-backend.md` §6.
 *
 * Every action also moves the listing (Reserved, Available, Adopted), which the cache fan-out
 * covers: `adoption-requests` refreshes `adoption-listings` (services/cache.ts).
 */

const PATH = '/api/adoption-requests';

export const AdoptionRequestStatus = {
  Pending: 0,
  Accepted: 1,
  Declined: 2,
  Withdrawn: 3,
  Closed: 4,
  Completed: 5,
} as const;
export type AdoptionRequestStatusValue =
  (typeof AdoptionRequestStatus)[keyof typeof AdoptionRequestStatus];

/** Whose requests a search returns: sent by the caller, received on their listings, or all (admins). */
export const AdoptionRequestView = { Sent: 0, Received: 1, All: 2 } as const;
export type AdoptionRequestViewValue =
  (typeof AdoptionRequestView)[keyof typeof AdoptionRequestView];

export const AdoptionHousingType = { Apartment: 0, House: 1, Other: 2 } as const;
export const AdoptionYardType = { None: 0, Unfenced: 1, Fenced: 2 } as const;

/** Statuses of a request still waiting for its end (it holds a place toward the caps). */
export const OPEN_REQUEST_STATUSES: readonly number[] = [
  AdoptionRequestStatus.Pending,
  AdoptionRequestStatus.Accepted,
];

/**
 * The listing as a request names it. For the requester of a taken-down listing, `title`, `name`,
 * `speciesDetail`, `breed`, `city` and `photoUrl` are null; a deleted listing's card has no photo.
 */
export type AdoptionListingCardDto = {
  id: number;
  title: string | null;
  name: string | null;
  species: number;
  speciesDetail: string | null;
  breed: string | null;
  sex: number;
  city: string | null;
  photoUrl: string | null;
  status: number;
  approvalStatus: number;
  takenDown: boolean;
  /** UTC instant; set while Reserved: since when a paused requester waits. */
  reservedAt: string | null;
  listedBy: AdoptionPerson | null;
};

/** A request as the API reads it (adoption-backend.md §6.5). The questionnaire is null when withheld. */
export type AdoptionRequestDto = {
  id: number;
  adoptionListingId: number;
  adoptionListing: AdoptionListingCardDto;
  requester: AdoptionPerson | null;
  message: string | null;
  city: string | null;
  housingType: number | null;
  yardType: number | null;
  /** Kept only when renting. */
  isRenting: boolean | null;
  landlordAllowsPets: boolean | null;
  hasChildren: boolean | null;
  /** Details kept only with other pets. */
  hasOtherPets: boolean | null;
  otherPetsDetails: string | null;
  experience: string | null;
  hoursAlonePerDay: number | null;
  /** The requester's own; the lister's once Accepted or Completed; admins'. */
  requesterContact: string | null;
  confirmsAdult: boolean;
  acceptsAgreement: boolean;
  /** Set by the server: the agreement version the requester confirmed; null when none. */
  agreementVersion: string | null;
  status: number;
  /** From a decline or a release; both parties. */
  declineReason: string | null;
  /** The lister's own; the requester's once Accepted or Completed; admins'. */
  listerContactReply: string | null;
  /** UTC instants. */
  decidedAt: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** The viewer sent it. */
  isMine: boolean;
  /** The viewer is the lister. */
  isForMyListing: boolean;
  /** Lister and admins only. */
  requesterAdoptionsLastYear: number | null;
  /** Moderators closed it after a report: its texts and contacts read null for both parties. */
  closedByModerator: boolean;
  /** The lister's view of a request that ended over 30 days ago. */
  answersWithheld: boolean;
};

/** `POST /api/adoption-requests`. No `agreementVersion`: the server sets it. */
export type CreateAdoptionRequestWrite = {
  adoptionListingId: number;
  message: string;
  city: string;
  housingType: number;
  yardType: number;
  isRenting: boolean;
  /** null unless renting. */
  landlordAllowsPets: boolean | null;
  hasChildren: boolean;
  hasOtherPets: boolean;
  /** null unless `hasOtherPets`. */
  otherPetsDetails: string | null;
  experience: string | null;
  hoursAlonePerDay: number;
  requesterContact: string;
  /** Always shown, must be ticked. */
  confirmsAdult: boolean;
  /** The consent box's value while it is shown (the agreement is published); false otherwise. */
  acceptsAgreement: boolean;
};

export type AdoptionRequestQuery = {
  view: AdoptionRequestViewValue;
  status?: number;
  isOpen?: boolean;
  adoptionListingId?: number;
  page?: number;
  perPage?: number;
};

/** Requests, newest first. */
export function getAdoptionRequestsPage(
  q: AdoptionRequestQuery
): Promise<PagedResult<AdoptionRequestDto>> {
  return apiPage<AdoptionRequestDto>(PATH, {
    query: {
      View: q.view,
      Status: q.status,
      IsOpen: q.isOpen,
      AdoptionListingId: q.adoptionListingId,
      Page: q.page ?? 1,
      PerPage: q.perPage ?? 20,
    },
    fallback: 'Failed to load adoption requests.',
    context: 'getAdoptionRequestsPage',
  });
}

export function getAdoptionRequest(id: number): Promise<AdoptionRequestDto> {
  return apiJson<AdoptionRequestDto>(`${PATH}/${id}`, {
    fallback: 'Failed to load the adoption request.',
    context: 'getAdoptionRequest',
  });
}

export function createAdoptionRequest(
  write: CreateAdoptionRequestWrite
): Promise<AdoptionRequestDto> {
  return apiJson<AdoptionRequestDto>(PATH, {
    method: 'POST',
    body: write,
    fallback: 'Failed to send the adoption request.',
    context: 'createAdoptionRequest',
  });
}

const action = (id: number, name: string, body: object, fallback: string) =>
  apiJson<AdoptionRequestDto>(`${PATH}/${id}/${name}`, {
    method: 'POST',
    body,
    fallback,
    context: `${name}AdoptionRequest`,
  });

/** An optional reason goes out trimmed, or as null. */
const reasonBody = (reason?: string | null) => ({ reason: reason?.trim() || null });

/** The lister accepts: the listing is reserved and both contacts are revealed. */
export function acceptAdoptionRequest(id: number, contactReply: string) {
  return action(
    id,
    'accept',
    { contactReply: contactReply.trim() },
    'Failed to accept the request.'
  );
}

export function declineAdoptionRequest(id: number, reason?: string | null) {
  return action(id, 'decline', reasonBody(reason), 'Failed to decline the request.');
}

/** The lister lets an accepted request go: the listing is available again. */
export function releaseAdoptionRequest(id: number, reason?: string | null) {
  return action(id, 'release', reasonBody(reason), 'Failed to release the request.');
}

/** The requester takes their request back. */
export function withdrawAdoptionRequest(id: number) {
  return action(id, 'withdraw', {}, 'Failed to withdraw the request.');
}

/** "Mark as adopted": completes the accepted request; the listing becomes Adopted. */
export function completeAdoptionRequest(id: number) {
  return action(id, 'complete', {}, 'Failed to mark the adoption.');
}
