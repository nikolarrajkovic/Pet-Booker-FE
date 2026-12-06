import { getAdoptionSummary } from '../../services/adoption-listings';
import { isCommunityLive } from '../../navigation/communityFeatures';

/**
 * How many adoption listings wait for an admin, for the dashboard tile's badge: null while
 * adoption is dark (nothing is asked) or when the summary fails. Fail-soft, because until
 * AuthApi's role sync grants the summary it answers 401, and a badge must not blank the dashboard.
 */
export async function loadAdoptionQueueCount(): Promise<number | null> {
  if (!isCommunityLive('adoption')) return null;
  try {
    const summary = await getAdoptionSummary();
    return summary.awaitingModeration ?? 0;
  } catch {
    return null;
  }
}
