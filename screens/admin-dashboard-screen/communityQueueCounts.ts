import { getAdoptionSummary } from '../../services/adoption-listings';
import { isCommunityAreaShown } from '../../navigation/communityAreas';
import { ContentReportStatus, countContentReports } from '../../services/content-reports';

/**
 * How many adoption listings wait for an admin, for the dashboard tile's badge: null while
 * adoption is hidden in this build (nothing is asked) or when the summary fails. Fail-soft, because until
 * AuthApi's role sync grants the summary it answers 401, and a badge must not blank the dashboard.
 */
export async function loadAdoptionQueueCount(): Promise<number | null> {
  if (!isCommunityAreaShown('adoption')) return null;
  try {
    const summary = await getAdoptionSummary();
    return summary.awaitingModeration ?? 0;
  } catch {
    return null;
  }
}

/**
 * Open content report cases, for the Reports tile's badge: null when the count fails (fail-soft,
 * as above).
 */
export async function loadOpenReportCount(): Promise<number | null> {
  try {
    return await countContentReports(ContentReportStatus.Open);
  } catch {
    return null;
  }
}
