import { ApprovalStatus } from '../../services/service-providers';
import { AdoptionListingStatus, type AdoptionListingDto } from '../../services/adoption-listings';

type ModerationFields = Pick<
  AdoptionListingDto,
  'approvalStatus' | 'status' | 'takenDown' | 'openRequestCount'
>;

const isOpen = (listing: ModerationFields) =>
  listing.status === AdoptionListingStatus.Available ||
  listing.status === AdoptionListingStatus.Reserved;

/** Approve (A3): a Pending or Declined listing that is still open and not taken down. */
export function canApprove(listing: ModerationFields): boolean {
  return (
    listing.approvalStatus !== ApprovalStatus.Approved && isOpen(listing) && !listing.takenDown
  );
}

/** Decline: any listing not yet taken down. */
export function canDecline(listing: ModerationFields): boolean {
  return !listing.takenDown;
}

/**
 * Whether only a takedown is possible (A3): asking for changes needs a listing that is open,
 * not already Declined, and has no open request.
 */
export function mustTakeDown(listing: ModerationFields): boolean {
  return (
    (listing.openRequestCount ?? 0) > 0 ||
    listing.approvalStatus === ApprovalStatus.Declined ||
    !isOpen(listing)
  );
}
