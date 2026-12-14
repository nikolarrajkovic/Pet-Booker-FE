import type { EnumName, TranslationKey } from '../../i18n';
import { formatShortDate } from '../../i18n/dates';
import { formatDateOnly, parseDateOnly } from '../../services/date-only';
import { PetSpecies, speciesLabel } from '../../services/pets';
import { ApprovalStatus } from '../../services/service-providers';
import {
  ADOPTION_CONFIRM_DUE_DAYS,
  ADOPTION_REQUEST_NUDGE_DAYS,
  ADOPTION_STALE_DAYS,
  AdoptionListingPurpose,
  AdoptionListingStatus,
  FOSTER_PROVISIONS,
  type AdoptionListingDto,
} from '../../services/adoption-listings';
import { AdoptionRequestStatus, type AdoptionRequestDto } from '../../services/adoption-requests';

/**
 * Display rules for adoption listings and requests, pure and shared by every adoption screen
 * (backend `docs/community/adoption-frontend.md` §2.4, §4.1, §4.3). The functions that word
 * something take the locale helpers first (`useLocale()` passes as is).
 *
 * Dates: `today` is the business date as "YYYY-MM-DD"; date-only fields are "YYYY-MM-DD" too, so
 * they compare as text. Instants (`lastConfirmedAt`) are read on this device's calendar.
 */

export type AdoptionLocale = {
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
  tPlural: (
    n: number,
    keys: { one: TranslationKey; few: TranslationKey; many: TranslationKey },
    params?: Record<string, string | number>
  ) => string;
  tEnum: (enumName: EnumName, value: number | null | undefined, fallback?: string) => string;
};

const AGE_YEARS = {
  one: 'adoption.ageYearsOne',
  few: 'adoption.ageYearsFew',
  many: 'adoption.ageYears',
} as const;
const AGE_MONTHS = {
  one: 'adoption.ageMonthsOne',
  few: 'adoption.ageMonthsFew',
  many: 'adoption.ageMonths',
} as const;

/** Whole days from `from` to `to` (both "YYYY-MM-DD"); null when either is unreadable. */
export function daysBetween(from: string, to: string): number | null {
  const a = parseDateOnly(from);
  const b = parseDateOnly(to);
  if (!a || !b) return null;
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

/** Whole months from a birth date to today (a month counts once its day is reached). */
function monthsOld(birthDate: string, today: string): number | null {
  const born = parseDateOnly(birthDate);
  const now = parseDateOnly(today);
  if (!born || !now) return null;
  let months = (now.getFullYear() - born.getFullYear()) * 12 + (now.getMonth() - born.getMonth());
  if (now.getDate() < born.getDate()) months -= 1;
  return Math.max(0, months);
}

/**
 * How old an animal is, in words: "under a month", "5 months", "2 years"; an estimated birth date
 * reads "about 2 years". Under a year it counts months, from a year whole years.
 */
export function ageLabel(
  locale: AdoptionLocale,
  birthDate: string,
  isEstimated: boolean,
  today: string
): string {
  const months = monthsOld(birthDate, today);
  if (months == null) return '';
  const age =
    months < 1
      ? locale.t('adoption.ageUnderMonth')
      : months < 12
        ? locale.tPlural(months, AGE_MONTHS)
        : locale.tPlural(Math.floor(months / 12), AGE_YEARS);
  return isEstimated && months >= 1 ? locale.t('adoption.ageAbout', { age }) : age;
}

const isDogOrCat = (species: number) => species === PetSpecies.Dog || species === PetSpecies.Cat;

/**
 * A listing for a temporary home (fostering, `fostering.md`). A listing with no purpose, from a
 * server before fostering, is an adoption listing.
 */
export const isFosterListing = (dto: { purpose?: number | null }) =>
  dto.purpose === AdoptionListingPurpose.Foster;

/** What a foster listing's lister provides, as labels in the app's order (none: an empty list). */
export function fosterProvisionLabels(
  locale: Pick<AdoptionLocale, 'tEnum'>,
  bits: number
): string[] {
  return FOSTER_PROVISIONS.filter((bit) => (bits & bit) === bit).map((bit) =>
    locale.tEnum('fosterProvision', bit, '')
  );
}

/**
 * The short facts of a listing, in reading order: the kind of animal (an Other animal's own
 * words), breed, sex, age, the age band (dogs and cats only), size, colour. Empty ones are left out.
 */
export function listingFacts(
  locale: AdoptionLocale,
  dto: Pick<
    AdoptionListingDto,
    | 'species'
    | 'speciesDetail'
    | 'breed'
    | 'sex'
    | 'birthDate'
    | 'isBirthDateEstimated'
    | 'ageBand'
    | 'size'
    | 'color'
  >,
  today: string
): string[] {
  const facts = [
    speciesLabel(locale.tEnum, dto.species, dto.speciesDetail),
    dto.breed?.trim() ?? '',
    dto.sex ? locale.tEnum('sex', dto.sex, '') : '',
    ageLabel(locale, dto.birthDate, dto.isBirthDateEstimated, today),
    isDogOrCat(dto.species) && dto.ageBand != null
      ? locale.tEnum('adoptionAgeBand', dto.ageBand, '')
      : '',
    dto.size != null ? locale.tEnum('adoptionSize', dto.size, '') : '',
    dto.color?.trim() ?? '',
  ];
  return facts.filter((fact) => fact.length > 0);
}

export type BadgeTone = 'amber' | 'blue' | 'brand' | 'grey' | 'green' | 'red';
export type AdoptionBadge = { key: string; tone: BadgeTone; label: string };

/**
 * The later of the ready date and a found animal's hold date, or null: when it may leave. A foster
 * listing's move-in waits for the ready date only: the hold stops a found animal getting a new
 * owner, not a temporary home meanwhile (fostering.md §3.2).
 */
export function readyDate(
  dto: Pick<AdoptionListingDto, 'availableFrom' | 'foundHoldUntil'> & { purpose?: number | null }
): string | null {
  const dates = [dto.availableFrom, isFosterListing(dto) ? null : dto.foundHoldUntil]
    .map((d) => d?.slice(0, 10))
    .filter((d): d is string => !!d);
  if (dates.length === 0) return null;
  return dates.sort().at(-1)!;
}

const showDate = (value: string) => {
  const date = parseDateOnly(value);
  return date ? formatShortDate(date) : value;
};

/**
 * The badges a public card shows: "Temporary home" (green, a foster listing), Reserved (amber),
 * Adopted or In a temporary home (blue), Requested (brand, while the viewer's request is open) and
 * "Ready from {date}" (grey, while the ready date is ahead).
 */
export function listingBadges(
  locale: AdoptionLocale,
  dto: Pick<AdoptionListingDto, 'status' | 'myRequest' | 'availableFrom'> & {
    purpose?: number | null;
  },
  today: string
): AdoptionBadge[] {
  const badges: AdoptionBadge[] = [];
  if (isFosterListing(dto)) {
    badges.push({ key: 'foster', tone: 'green', label: locale.t('adoption.fosterBadge') });
  }
  if (
    dto.status === AdoptionListingStatus.Reserved ||
    dto.status === AdoptionListingStatus.Adopted ||
    dto.status === AdoptionListingStatus.Fostered
  ) {
    badges.push({
      key: 'status',
      tone: dto.status === AdoptionListingStatus.Reserved ? 'amber' : 'blue',
      label: locale.tEnum('adoptionListingStatus', dto.status, ''),
    });
  }
  const mine = dto.myRequest?.status;
  if (mine === AdoptionRequestStatus.Pending || mine === AdoptionRequestStatus.Accepted) {
    badges.push({ key: 'requested', tone: 'brand', label: locale.t('adoption.requestedChip') });
  }
  const ready = dto.availableFrom?.slice(0, 10);
  if (ready && ready > today) {
    badges.push({
      key: 'readyFrom',
      tone: 'grey',
      label: locale.t('adoption.readyFrom', { date: showDate(ready) }),
    });
  }
  return badges;
}

/** The tone of a request's status badge (its label is `tEnum('adoptionRequestStatus', status)`). */
export function requestBadge(status: number): BadgeTone {
  switch (status) {
    case AdoptionRequestStatus.Pending:
      return 'amber';
    case AdoptionRequestStatus.Accepted:
      return 'green';
    case AdoptionRequestStatus.Declined:
      return 'red';
    case AdoptionRequestStatus.Completed:
      return 'blue';
    default:
      return 'grey';
  }
}

const EMAIL = /[^\s@<>()]+@[^\s@<>()]+\.[a-z]{2,}/i;

/** A `tel:` or `mailto:` link for a revealed contact; null for anything else ("Viber after 6pm"). */
export function contactLink(value: string | null | undefined): string | null {
  const text = value?.trim() ?? '';
  if (!text) return null;
  if (/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(text)) return `mailto:${text}`;
  const digits = text.replace(/[^\d]/g, '');
  if (/^\+?[\d\s\-()/.]+$/.test(text) && digits.length >= 7 && digits.length <= 15) {
    return `tel:${text.startsWith('+') ? '+' : ''}${digits}`;
  }
  return null;
}

/** 8+ digits allowing spaces, dashes, dots, slashes and brackets between them. */
const PHONE = /\+?\d(?:[\s\-./()]{0,2}\d){7,}/g;
/** Two years side by side ("2019-2021") are not a phone number. */
const YEAR_RANGE = /^(?:19|20)\d{2}\s*[-/–]\s*(?:19|20)\d{2}$/;
const URL_LIKE =
  /(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]+\.(?:com|rs|net|org|info|io|me|eu|co|ru|ba|hr)\b(?:\/\S*)?/i;
const MESSENGER =
  /\b(?:viber|vajber|whats\s?app|telegram|instagram|insta|facebook|signal)\b|(?:вайбер|ватсап|вотсап|телеграм|инстаграм)/i;
const HANDLE = /(?:^|\s)@[a-z0-9_.]{2,}/i;

/**
 * Whether a free text carries a way to reach someone outside the app: an e-mail, a phone number
 * (8+ digits), a link, a messenger's name or an @handle. A soft check before a request is sent; the
 * server has the final word (`Adoption_ContactInMessage`). Ordinary words ("dinamičan") and a year
 * pass.
 */
export function containsContactDetails(text: string | null | undefined): boolean {
  const value = text ?? '';
  if (!value.trim()) return false;
  if (EMAIL.test(value) || URL_LIKE.test(value) || MESSENGER.test(value) || HANDLE.test(value)) {
    return true;
  }
  for (const match of value.matchAll(PHONE)) {
    if (!YEAR_RANGE.test(match[0].trim())) return true;
  }
  return false;
}

/** Who is looking at a listing, for its call to action (from auth, the user record and the summary). */
export type AdoptionViewer = {
  signedIn: boolean;
  /** A managed business login (no user row). */
  isBusiness: boolean;
  /** A stored date of birth under 18. */
  isUnderage: boolean;
  /** From the summary; null until it has loaded (no pre-check then). */
  sentOpenTowardCap: number | null;
  maxOpenRequests: number | null;
  today: string;
};

/**
 * A listing page's call to action (frontend design §4.3, first match wins). The reasons are
 * `adoption.*` keys whose `{name}` is `dto.name ?? dto.title`, `{giver}` the lister's display name
 * and `{status}` the viewer's request status label.
 */
export type RequestCta =
  /** "Request adoption": a guest signs in first. `readyFrom` adds "Ready to go … from {date}". */
  | { kind: 'request'; requiresSignIn: boolean; readyFrom: string | null }
  /**
   * "View your request", with `adoption.requestedLine` (`offeredLine` on a foster listing); a carer
   * whose stay is in progress gets "Open the stay" (`stay`).
   */
  | {
      kind: 'viewRequest';
      requestId: number;
      requestStatus: number;
      reason: TranslationKey;
      stay?: boolean;
    }
  /** The lister sees the owner panel instead. */
  | { kind: 'owner' }
  /** No button, only the reason. */
  | { kind: 'hidden'; reason: TranslationKey }
  /** A disabled button with the reason under it. */
  | { kind: 'disabled'; reason: TranslationKey };

export function requestCtaOf(
  dto: Pick<
    AdoptionListingDto,
    'isMine' | 'myRequest' | 'status' | 'acceptsRequests' | 'availableFrom'
  > & { purpose?: number | null },
  viewer: AdoptionViewer
): RequestCta {
  const ready = dto.availableFrom?.slice(0, 10);
  const readyFrom = ready && ready > viewer.today ? ready : null;

  if (!viewer.signedIn) return { kind: 'request', requiresSignIn: true, readyFrom };
  if (viewer.isBusiness) return { kind: 'hidden', reason: 'adoption.blockProviderProfile' };
  if (dto.isMine) return { kind: 'owner' };

  const mine = dto.myRequest;
  if (
    mine &&
    (mine.status === AdoptionRequestStatus.Pending ||
      mine.status === AdoptionRequestStatus.Accepted)
  ) {
    return {
      kind: 'viewRequest',
      requestId: mine.id,
      requestStatus: mine.status,
      reason: isFosterListing(dto) ? 'adoption.offeredLine' : 'adoption.requestedLine',
    };
  }
  // Fostering: the animal is in a temporary home. Its carer opens the stay; anyone else is told.
  if (dto.status === AdoptionListingStatus.Fostered) {
    if (mine?.status === AdoptionRequestStatus.Completed) {
      return {
        kind: 'viewRequest',
        requestId: mine.id,
        requestStatus: mine.status,
        reason: 'adoption.fosterStayingWithYou',
        stay: true,
      };
    }
    return { kind: 'hidden', reason: 'adoption.blockFostered' };
  }
  if (mine?.status === AdoptionRequestStatus.Declined) {
    return { kind: 'disabled', reason: 'adoption.blockDeclinedBefore' };
  }
  if (dto.status === AdoptionListingStatus.Reserved) {
    return {
      kind: 'disabled',
      reason: isFosterListing(dto) ? 'adoption.blockReservedFoster' : 'adoption.blockReserved',
    };
  }
  if (dto.status === AdoptionListingStatus.Adopted) {
    return { kind: 'hidden', reason: 'adoption.blockAdopted' };
  }
  if (!dto.acceptsRequests) return { kind: 'disabled', reason: 'adoption.blockNotAccepting' };
  if (viewer.isUnderage) return { kind: 'disabled', reason: 'adoption.blockUnderage' };
  if (
    viewer.maxOpenRequests != null &&
    viewer.sentOpenTowardCap != null &&
    viewer.sentOpenTowardCap >= viewer.maxOpenRequests
  ) {
    return { kind: 'disabled', reason: 'adoption.blockOpenRequestLimit' };
  }
  return { kind: 'request', requiresSignIn: false, readyFrom };
}

type FreshnessFields = Pick<
  AdoptionListingDto,
  'isMine' | 'approvalStatus' | 'status' | 'takenDown' | 'lastConfirmedAt' | 'isUnconfirmed'
>;

/** Days since the lister last confirmed an Available, approved listing; null when it doesn't apply. */
function daysUnconfirmed(dto: FreshnessFields, today: string): number | null {
  if (
    dto.approvalStatus !== ApprovalStatus.Approved ||
    dto.status !== AdoptionListingStatus.Available ||
    dto.takenDown ||
    !dto.lastConfirmedAt
  ) {
    return null;
  }
  const confirmed = new Date(dto.lastConfirmedAt);
  if (Number.isNaN(confirmed.getTime())) return null;
  return daysBetween(formatDateOnly(confirmed), today);
}

/** "Still available?" is due: the lister's listing hasn't been confirmed for 30 days (BE-7). */
export function confirmDue(dto: FreshnessFields, today: string): boolean {
  const days = daysUnconfirmed(dto, today);
  return dto.isMine && days != null && days >= ADOPTION_CONFIRM_DUE_DAYS;
}

/**
 * Unconfirmed for 45 days: the listing has left the public list until its lister confirms it
 * (BE-7). Only the lister and admins can tell (they alone read `lastConfirmedAt`). The server's
 * `isUnconfirmed` decides when it came with the listing; the day count on this device's calendar
 * is the fallback, and can be a day apart from it.
 */
export function isStale(dto: FreshnessFields, today: string): boolean {
  const days = daysUnconfirmed(dto, today);
  if (days == null) return false;
  if (dto.isUnconfirmed != null) return dto.isUnconfirmed;
  return days >= ADOPTION_STALE_DAYS;
}

/**
 * When the listing leaves the public list unless it is confirmed: the server's `confirmBy`, else
 * 45 days after `lastConfirmedAt`; null for a listing freshness doesn't apply to.
 */
export function confirmByDate(
  dto: FreshnessFields & Pick<AdoptionListingDto, 'confirmBy'>,
  today: string
): Date | null {
  if (daysUnconfirmed(dto, today) == null) return null;
  const by = dto.confirmBy
    ? new Date(dto.confirmBy)
    : new Date(new Date(dto.lastConfirmedAt!).getTime() + ADOPTION_STALE_DAYS * 86_400_000);
  return Number.isNaN(by.getTime()) ? null : by;
}

/**
 * How many days the member's own request has waited for an answer, once that is 7 or more
 * (`noAnswerYet`), else null: only a Pending request the member sent, and not while the animal is
 * reserved for someone else (that banner says why there is no answer).
 */
export function unansweredDays(
  request: Pick<AdoptionRequestDto, 'isMine' | 'status' | 'createdAt' | 'adoptionListing'>,
  today: string
): number | null {
  if (!request.isMine || request.status !== AdoptionRequestStatus.Pending) return null;
  if (request.adoptionListing.status === AdoptionListingStatus.Reserved) return null;
  const sent = new Date(request.createdAt);
  if (Number.isNaN(sent.getTime())) return null;
  const days = daysBetween(formatDateOnly(sent), today);
  return days != null && days >= ADOPTION_REQUEST_NUDGE_DAYS ? days : null;
}

/**
 * Whether the listing is public, so its photos load as plain images for anyone: Approved, not
 * taken down, not Withdrawn, not Fostered (the animal is in someone's home) and not stale.
 * Otherwise only its lister and admins can load them (`PrivateImage`), and anyone else gets a
 * placeholder.
 */
export function listingIsPublic(dto: FreshnessFields, today: string): boolean {
  return (
    dto.approvalStatus === ApprovalStatus.Approved &&
    !dto.takenDown &&
    dto.status !== AdoptionListingStatus.Withdrawn &&
    dto.status !== AdoptionListingStatus.Fostered &&
    !isStale(dto, today)
  );
}

/**
 * Whether a stored "YYYY-MM-DD" date of birth is under 18 years before today. A member with no
 * stored date is not under 18 here: the 18+ box is then the whole check, as on the server.
 */
export function isUnder18(dateOfBirth: string | null | undefined, today: string): boolean {
  const born = parseDateOnly(dateOfBirth);
  const now = parseDateOnly(today);
  if (!born || !now) return false;
  const eighteenth = new Date(born.getFullYear() + 18, born.getMonth(), born.getDate());
  return now < eighteenth;
}
