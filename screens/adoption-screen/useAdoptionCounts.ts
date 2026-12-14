import { useAuth } from '../../context/AuthContext';
import { useResource } from '../../hooks/useResource';
import { getAdoptionSummary, type AdoptionSummaryDto } from '../../services/adoption-listings';

export type AdoptionCounts = {
  summary: AdoptionSummaryDto | null;
  receivedPending: number | null;
  sentAccepted: number | null;
  sentOpen: number | null;
  activeListings: number | null;
  /** Fostering: the member's stays as the carer, as the lister, and those ending within a week. */
  fosteringNow: number | null;
  fosteredOut: number | null;
  staysEndingSoon: number | null;
};

/**
 * The signed-in member's adoption counts, from the one summary every count in the app reads
 * (backend `docs/community/adoption-frontend.md` §6.2). Fail-soft: every count is null until the
 * summary has loaded, and stays null if it fails, so a badge simply doesn't show. Business logins
 * have no user row and get nothing.
 */
export function useAdoptionCounts(enabled = true): AdoptionCounts {
  const { isLoggedIn, isProviderProfile, currentUser } = useAuth();
  const userId = currentUser?.id ?? 0;
  const { data } = useResource(['adoption-listings', 'summary', userId], getAdoptionSummary, {
    enabled: enabled && isLoggedIn && !isProviderProfile && userId > 0,
  });
  const summary = data ?? null;
  return {
    summary,
    receivedPending: summary?.receivedPending ?? null,
    sentAccepted: summary?.sentAccepted ?? null,
    sentOpen: summary?.sentOpen ?? null,
    activeListings: summary?.activeListings ?? null,
    fosteringNow: summary?.fosteringNow ?? null,
    fosteredOut: summary?.fosteredOut ?? null,
    staysEndingSoon: summary?.staysEndingSoon ?? null,
  };
}

export type AdoptionTileTarget =
  | { name: 'MyAdoptions'; params: { tab: 'received' | 'sent' | 'fostering' } }
  | { name: 'AdoptionList'; params?: undefined };

/**
 * Where the Community hub's adoption card leads: to the requests waiting for the member's answer,
 * else to the stays that end within a week (FE-FO2), else to a request of theirs that was
 * accepted, else to the list.
 */
export function adoptionTileTarget(
  counts: Pick<AdoptionCounts, 'receivedPending' | 'sentAccepted'> &
    Partial<Pick<AdoptionCounts, 'staysEndingSoon'>>
): AdoptionTileTarget {
  if ((counts.receivedPending ?? 0) > 0) {
    return { name: 'MyAdoptions', params: { tab: 'received' } };
  }
  if ((counts.staysEndingSoon ?? 0) > 0) {
    return { name: 'MyAdoptions', params: { tab: 'fostering' } };
  }
  if ((counts.sentAccepted ?? 0) > 0) return { name: 'MyAdoptions', params: { tab: 'sent' } };
  return { name: 'AdoptionList' };
}
