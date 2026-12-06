import { formatShortDate } from '../../i18n/dates';
import { parseDateOnly } from '../../services/date-only';
import type { AdoptionListingDto } from '../../services/adoption-listings';
import { ApprovalStatus } from '../../services/service-providers';
import {
  listingFacts,
  listingIsPublic,
  type AdoptionLocale,
} from '../adoption-screen/adoptionFormat';
import { flagLabels } from '../adoption-screen/components/ModerationFlagChips';
import { canApprove, canDecline } from '../adoption-screen/listingModeration';

export type ModerationStatus = 'pending' | 'approved' | 'rejected';

/** A listing as a moderation row or card shows it. */
export type ListingModerationItem = {
  id: number;
  listing: AdoptionListingDto;
  title: string;
  /** "Dog · Mixed breed". */
  kind: string;
  /** The rest of the facts: sex, age, size, colour. */
  facts: string;
  flags: string[];
  lister: string;
  city: string;
  description: string;
  submitted: string;
  status: ModerationStatus;
  declineReason: string | null;
  takenDownOn: string | null;
  isPublic: boolean;
  cover: string | null;
  /** Up to three photos, the cover first. */
  photos: string[];
  canApprove: boolean;
  canDecline: boolean;
};

const STATUS: Record<number, ModerationStatus> = {
  [ApprovalStatus.Pending]: 'pending',
  [ApprovalStatus.Approved]: 'approved',
  [ApprovalStatus.Declined]: 'rejected',
};

const shortDate = (instant: string | null | undefined) => {
  if (!instant) return '';
  const date = instant.length === 10 ? parseDateOnly(instant) : new Date(instant);
  return date && !Number.isNaN(date.getTime()) ? formatShortDate(date) : '';
};

/** A listing → the queue's view of it, its texts in the reader's language. */
export function listingToModerationItem(
  locale: AdoptionLocale,
  dto: AdoptionListingDto,
  today: string
): ListingModerationItem {
  const [species = '', breed, ...rest] = listingFacts(locale, dto, today);
  const hasBreed = !!dto.breed?.trim();
  const ordered = [...dto.photos].sort((a, b) => Number(b.isSelected) - Number(a.isSelected));
  return {
    id: dto.id,
    listing: dto,
    title: dto.title,
    kind: hasBreed ? `${species} · ${breed}` : species,
    facts: (hasBreed ? rest : [breed, ...rest].filter(Boolean)).join(' · '),
    flags: flagLabels(locale.tEnum, locale.t('admin.flagOther'), dto.moderationFlags),
    lister: dto.listedBy?.displayName ?? locale.t('community.deletedMember'),
    city: [dto.city, dto.municipality].filter(Boolean).join(', '),
    description: dto.description,
    submitted: shortDate(dto.updatedAt),
    status: STATUS[dto.approvalStatus] ?? 'pending',
    declineReason: dto.declineReason,
    takenDownOn: dto.takenDown ? shortDate(dto.takenDownAt) || '—' : null,
    isPublic: listingIsPublic(dto, today),
    cover: ordered[0]?.src ?? dto.photoUrl,
    photos: ordered.slice(0, 3).map((p) => p.src),
    canApprove: canApprove(dto),
    canDecline: canDecline(dto),
  };
}
