import { AdoptionListingStatus } from '../../services/adoption-listings';
import {
  AdoptionRequestStatus,
  type AdoptionListingCardDto,
  type AdoptionRequestDto,
} from '../../services/adoption-requests';
import { ApprovalStatus } from '../../services/service-providers';

/** What the viewer may do with a request (backend `docs/community/adoption-frontend.md` §4.2). */
export type RequestActions = {
  accept: boolean;
  /** Accept is shown but disabled: the listing is reserved for another request. */
  acceptBlockedReserved: boolean;
  decline: boolean;
  release: boolean;
  complete: boolean;
  withdraw: boolean;
};

const NONE: RequestActions = {
  accept: false,
  acceptBlockedReserved: false,
  decline: false,
  release: false,
  complete: false,
  withdraw: false,
};

/**
 * The lister answers a Pending request (Accept, Decline) and finishes or lets go of an Accepted one
 * (Mark as adopted, Release); the requester withdraws while it is open. Admins only read. A request
 * whose texts moderators removed offers nothing to either side but what the server still takes.
 */
export function requestActionsFor(dto: AdoptionRequestDto): RequestActions {
  const pending = dto.status === AdoptionRequestStatus.Pending;
  const accepted = dto.status === AdoptionRequestStatus.Accepted;
  if (dto.isForMyListing) {
    return {
      ...NONE,
      accept: pending,
      acceptBlockedReserved:
        pending && dto.adoptionListing.status === AdoptionListingStatus.Reserved,
      decline: pending,
      release: accepted,
      complete: accepted,
    };
  }
  if (dto.isMine) return { ...NONE, withdraw: pending || accepted };
  return NONE;
}

/** The animal's name as adoption copy uses it: its name, else the listing's title. */
export function animalName(card: AdoptionListingCardDto, fallback: string): string {
  return card.name?.trim() || card.title?.trim() || fallback;
}

/**
 * Whether the listing behind a request may be opened from it: always for the lister and admins;
 * for the requester only while it is approved and not taken down (otherwise its page answers 404).
 */
export function canOpenListing(dto: AdoptionRequestDto): boolean {
  if (!dto.isMine) return true;
  return (
    dto.adoptionListing.approvalStatus === ApprovalStatus.Approved && !dto.adoptionListing.takenDown
  );
}

/** A request is still open (it holds a place, and its contacts may still be revealed). */
export const isOpenRequest = (status: number) =>
  status === AdoptionRequestStatus.Pending || status === AdoptionRequestStatus.Accepted;
