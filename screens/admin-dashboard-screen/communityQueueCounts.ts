import { getAdoptionSummary } from '../../services/adoption-listings';
import { isCommunityLive } from '../../navigation/communityFeatures';
import { ContentReportStatus, countContentReports } from '../../services/content-reports';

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

/**
 * Open content report cases, for the Reports tile's badge: null while every Community area is
 * dark (nothing is asked) or when the count fails (fail-soft, as above).
 */
export async function loadOpenReportCount(): Promise<number | null> {
  if (!isCommunityLive()) return null;
  try {
    return await countContentReports(ContentReportStatus.Open);
  } catch {
    return null;
  }
}
