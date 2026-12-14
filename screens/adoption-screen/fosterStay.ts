import {
  ADOPTION_MAX_FOSTER_EXTENSION_WEEKS,
  ADOPTION_MAX_FOSTER_WEEKS,
  AdoptionListingPurpose,
  AdoptionListingStatus,
  FosterEndOutcome,
  type AdoptionListingDto,
} from '../../services/adoption-listings';
import {
  AdoptionRequestStatus,
  type AdoptionRequestDto,
  type FosterStayDto,
} from '../../services/adoption-requests';
import { formatDateOnly, parseDateOnly } from '../../services/date-only';
import { daysBetween, type AdoptionLocale } from './adoptionFormat';

/**
 * A foster stay as the app shows it (backend `docs/community/fostering.md` §3.2, §5.2; FE-FO2).
 * The stay lives on the request that became it: the lister extends or ends it, the carer may say
 * once that they can't continue, and only the lister ends it. Pure, so the rules are tested apart
 * from the screens. Dates are "YYYY-MM-DD".
 */

/** An offer of a temporary home: a request on a foster listing. */
export const isFosterRequest = (request: Pick<AdoptionRequestDto, 'adoptionListing'>) =>
  request.adoptionListing.purpose === AdoptionListingPurpose.Foster;

/** The viewer's side of a stay: the lister, the carer (who sent the offer), or neither (admins). */
export type StayRole = 'lister' | 'carer' | 'observer';

export function stayRole(request: Pick<AdoptionRequestDto, 'isMine' | 'isForMyListing'>): StayRole {
  if (request.isForMyListing) return 'lister';
  if (request.isMine) return 'carer';
  return 'observer';
}

/** Where a stay in progress stands against its end date. */
export type StayTiming =
  | { kind: 'endsIn'; days: number }
  | { kind: 'endsToday' }
  | { kind: 'overdue'; days: number };

/** "ends in {n} days", "ends today", or "ended {n} days ago, not closed yet"; null when unreadable. */
export function stayTiming(until: string, today: string): StayTiming | null {
  const days = daysBetween(today, until);
  if (days == null) return null;
  if (days > 0) return { kind: 'endsIn', days };
  if (days === 0) return { kind: 'endsToday' };
  return { kind: 'overdue', days: -days };
}

/** A "YYYY-MM-DD" date `weeks` weeks later; null when unreadable. */
export function addWeeks(date: string, weeks: number): string | null {
  const day = parseDateOnly(date);
  if (!day) return null;
  day.setDate(day.getDate() + weeks * 7);
  return formatDateOnly(day);
}

/**
 * The most weeks the stay may be extended by now: 26 at a time, and never past 52 weeks from its
 * start (the server's two rules, pre-checked so the picker offers only what it will take).
 */
export function maxExtensionWeeks(stay: Pick<FosterStayDto, 'startedOn' | 'until'>): number {
  const ceiling = addWeeks(stay.startedOn, ADOPTION_MAX_FOSTER_WEEKS);
  const left = ceiling ? daysBetween(stay.until, ceiling) : null;
  if (left == null) return 0;
  return Math.max(0, Math.min(ADOPTION_MAX_FOSTER_EXTENSION_WEEKS, Math.floor(left / 7)));
}

/** What the viewer may do with a stay. A blocked "keeps the animal" carries its reason. */
export type StayActions = {
  extend: boolean;
  /** The extension's ceiling; 0 when the stay already runs 52 weeks. */
  extendMaxWeeks: number;
  end: boolean;
  /** "The carer keeps the animal" is offered (the listing allows it). */
  keepOffered: boolean;
  /** Why it is offered but can't be chosen yet; null when it can. */
  keepBlocked: { reason: 'foundHold'; until: string } | { reason: 'carerAccountClosed' } | null;
  cannotContinue: boolean;
};

const NONE: StayActions = {
  extend: false,
  extendMaxWeeks: 0,
  end: false,
  keepOffered: false,
  keepBlocked: null,
  cannotContinue: false,
};

/**
 * The lister extends or ends a stay in progress; the carer says once that they can't continue.
 * `listing` is the lister's read of the listing (whether the carer may keep the animal, and a
 * found animal's reclaim date); without it "keeps the animal" is not offered.
 */
export function stayActionsFor(
  request: Pick<AdoptionRequestDto, 'isMine' | 'isForMyListing' | 'stay' | 'requester'> & {
    adoptionListing: Pick<AdoptionRequestDto['adoptionListing'], 'status'>;
  },
  today: string,
  listing?: Pick<AdoptionListingDto, 'fosterMayAdopt' | 'foundHoldUntil'> | null
): StayActions {
  const stay = request.stay;
  if (!stay?.inProgress || request.adoptionListing.status !== AdoptionListingStatus.Fostered) {
    return NONE;
  }
  const role = stayRole(request);
  if (role === 'lister') {
    const extendMaxWeeks = maxExtensionWeeks(stay);
    const keepOffered = listing?.fosterMayAdopt === true;
    const hold = listing?.foundHoldUntil?.slice(0, 10) ?? null;
    const keepBlocked: StayActions['keepBlocked'] = !keepOffered
      ? null
      : hold && hold > today
        ? { reason: 'foundHold', until: hold }
        : !request.requester
          ? { reason: 'carerAccountClosed' }
          : null;
    return { ...NONE, extend: true, extendMaxWeeks, end: true, keepOffered, keepBlocked };
  }
  if (role === 'carer') return { ...NONE, cannotContinue: !stay.carerCannotContinueAt };
  return NONE;
}

/** The request is (or was) a stay: the animal moved in. */
export const hasStay = (request: Pick<AdoptionRequestDto, 'stay'>) => request.stay != null;

/**
 * A completed request that is an adoption, as the completed block shows it: any completed
 * adoption request, and a foster stay that ended with the carer keeping the animal.
 */
export function isAdoptedRequest(
  request: Pick<AdoptionRequestDto, 'status' | 'stay' | 'adoptionListing'>
): boolean {
  if (request.status !== AdoptionRequestStatus.Completed) return false;
  if (!isFosterRequest(request)) return true;
  return request.stay?.outcome === FosterEndOutcome.KeptByCarer;
}

/**
 * A request's status as its badge says it: "Stay in progress" while the animal is with the carer
 * (the request is Completed underneath, which would read as an adoption); the status otherwise.
 */
export function requestStatusLabel(
  locale: Pick<AdoptionLocale, 't' | 'tEnum'>,
  request: Pick<AdoptionRequestDto, 'status' | 'stay'>
): string {
  return request.stay?.inProgress
    ? locale.t('adoption.stayInProgressBadge')
    : locale.tEnum('adoptionRequestStatus', request.status, '');
}
