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
  /** Fostering: a stay that ended with the animal returned, or closed by the system. */
  Ended: 6,
} as const;
export type AdoptionRequestStatusValue =
  (typeof AdoptionRequestStatus)[keyof typeof AdoptionRequestStatus];

/**
 * Whose requests a search returns: sent by the caller, received on their listings, all (admins),
 * or the foster stays in progress on either side, soonest end first (`Stays`; admins get
 * everyone's). `Stays` takes no `isOpen`: a stay's request is Completed, which "open" leaves out.
 */
export const AdoptionRequestView = { Sent: 0, Received: 1, All: 2, Stays: 3 } as const;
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
  /** Fostering: `AdoptionListingPurpose` (0 Adoption, 1 Foster), and a foster listing's weeks. */
  purpose: number;
  fosterWeeks: number | null;
};

/**
 * A foster stay (`fostering.md` §2.8): the request became one when the animal moved in. Seen by
 * the two parties and admins, never withheld. Dates are "YYYY-MM-DD" (the business date), the
 * rest UTC instants.
 */
export type FosterStayDto = {
  startedOn: string;
  /** The end date as it stands; moved by an extension. */
  until: string;
  endedAt: string | null;
  /** `FosterEndOutcome` (0 Returned, 1 KeptByCarer, 2 Closed); null while in progress. */
  outcome: number | null;
  /** The lister's note on the end, shown to both. */
  endNote: string | null;
  /** The carer said they can't continue (once per stay), with their reason. */
  carerCannotContinueAt: string | null;
  carerCannotContinueReason: string | null;
  /** Moved in and not ended. */
  inProgress: boolean;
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
  /** Fostering: for how many weeks the requester can take the animal; withheld like the answers. */
  fosterWeeksOffered: number | null;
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
  /** The foster stay this request became; null when it never became one. */
  stay: FosterStayDto | null;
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
  /** A foster listing's offer: 1–52 weeks; null for an adoption. */
  fosterWeeksOffered: number | null;
  requesterContact: string;
  /** Always shown, must be ticked. */
  confirmsAdult: boolean;
  /**
   * The consent box's value while it is shown (the agreement is published, on an adoption);
   * false otherwise: no fostering agreement exists, so a foster offer never asks for it.
   */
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

/** Requests, newest first; stays (`View=Stays`), soonest end first. */
export function getAdoptionRequestsPage(
  q: AdoptionRequestQuery
): Promise<PagedResult<AdoptionRequestDto>> {
  const stays = q.view === AdoptionRequestView.Stays;
  return apiPage<AdoptionRequestDto>(PATH, {
    query: {
      View: q.view,
      Status: q.status,
      // A stay's request is Completed, which "open" would filter out.
      IsOpen: stays ? undefined : q.isOpen,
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

// ── Fostering: the stay (`fostering.md` §2.6) ───────────────────────────────────────────────────

/** The carer's "I can't continue" reason: 10 to 500 characters. */
export const FOSTER_CANNOT_CONTINUE_MIN = 10;
export const FOSTER_TEXT_MAX = 500;

/** The lister moves the stay's end date by `weeks` (1–26), at most 52 weeks from its start. */
export function extendFosterStay(id: number, weeks: number) {
  return action(id, 'extend-foster', { weeks }, 'Failed to extend the stay.');
}

/**
 * The lister ends the stay: the animal came back (`Returned`; `relist` keeps the listing open,
 * otherwise it is withdrawn), or the carer keeps it (`KeptByCarer`, where the listing allows it).
 * An optional note, which the carer reads.
 */
export function endFosterStay(
  id: number,
  end: { outcome: number; relist: boolean; note?: string | null }
) {
  return action(
    id,
    'end-foster',
    { outcome: end.outcome, relist: end.relist, note: end.note?.trim() || null },
    'Failed to end the stay.'
  );
}

/** The carer can't keep the animal any longer: tells the lister once, with a reason. */
export function carerCannotContinue(id: number, reason: string) {
  return action(id, 'cannot-continue', { reason: reason.trim() }, 'Failed to tell the lister.');
}
