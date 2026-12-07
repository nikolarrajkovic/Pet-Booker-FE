import { apiJson, apiPage, type PagedResult } from './http';
import type { CommunityMember } from '../components/community/MemberLine';

/**
 * Reporting Community content (backend `docs/community/forum.md` §3, BE-M2): what a member may
 * report, why, and the reports list. Enums are append-only ints, as the backend's.
 *
 * Until a kind of content is registered on the server (adoption's in BE-5, the forum's in BE-F1),
 * every report answers 422 "This content can't be reported."; the dialog shows that message.
 */

export const CommunityContentType = {
  AdoptionListing: 0,
  ForumTopic: 1,
  ForumReply: 2,
  AdoptionRequest: 3,
} as const;
export type CommunityContentTypeValue =
  (typeof CommunityContentType)[keyof typeof CommunityContentType];

export const ContentReportReason = {
  Spam: 0,
  Abuse: 1,
  AnimalCruelty: 2,
  SellingAnimals: 3,
  DangerousAdvice: 4,
  PersonalData: 5,
  Other: 6,
} as const;
export type ContentReportReasonValue =
  (typeof ContentReportReason)[keyof typeof ContentReportReason];
export const CONTENT_REPORT_REASONS: readonly ContentReportReasonValue[] =
  Object.values(ContentReportReason);

export const ContentReportStatus = { Open: 0, Resolved: 1, Dismissed: 2 } as const;
export const ContentReportResolution = {
  HideContent: 0,
  DeleteContent: 1,
  NoFurtherAction: 2,
} as const;
/** Whose reports a search returns: the caller's own, the admin queue (one row a case), or all. */
export const ContentReportView = { Mine: 0, Queue: 1, All: 2 } as const;

/** Details are free text; required for Other (forum.md §4.3). */
export const REPORT_DETAILS_MAX = 1000;

/** What a report is about, as an admin reads it (BE-M2 `CommunityContentReadDto`). */
export type CommunityContentDto = {
  type: number;
  id: number;
  title: string;
  excerpt: string;
  isHidden: boolean;
  /** `ContentHiddenSource`: Moderator 0, CommunityReports 1, ContentFilter 2. */
  hiddenSource: number | null;
  isDeleted: boolean;
  /** A reply's topic. */
  forumTopicId: number | null;
  author: CommunityMember | null;
  /** Photos kept as evidence after a removal, readable by admins only. */
  heldPhotoSrcs: string[];
};

export type ContentReportDto = {
  id: number;
  targetType: number;
  targetId: number;
  reason: number;
  details: string | null;
  status: number;
  resolution: number | null;
  createdAt: string;
  resolvedAt: string | null;
  isAutomatic: boolean;
  isPriority: boolean;
  /** Admin fields: null, false, 0 or [] on a member's own reports. */
  reporter: CommunityMember | null;
  reportedUser: CommunityMember | null;
  contentSnapshot: string | null;
  resolutionNote: string | null;
  resolvedBy: CommunityMember | null;
  moderationActionId: number | null;
  groupReportCount: number;
  groupReasons: number[];
  isOverdue: boolean;
  /** Admins only; null on a member's own reports. */
  target: CommunityContentDto | null;
};

export type ReportContentInput = {
  targetType: CommunityContentTypeValue;
  targetId: number;
  reason: ContentReportReasonValue;
  details?: string | null;
};

/** Files a report. The reporter stays anonymous to the member reported. */
export function reportContent(input: ReportContentInput): Promise<ContentReportDto> {
  return apiJson<ContentReportDto>('/api/content-reports', {
    method: 'POST',
    body: {
      targetType: input.targetType,
      targetId: input.targetId,
      reason: input.reason,
      details: input.details?.trim() || null,
    },
    fallback: 'Failed to send the report.',
    context: 'reportContent',
  });
}

export type ContentReportQuery = {
  view?: number;
  status?: number;
  targetType?: number;
  targetId?: number;
  order?: number;
  page?: number;
  perPage?: number;
};

const reportQuery = (q: ContentReportQuery) => ({
  View: q.view,
  Status: q.status,
  TargetType: q.targetType,
  TargetId: q.targetId,
  Order: q.order,
  Page: q.page ?? 1,
  PerPage: q.perPage ?? 20,
});

export function getContentReportsPage(
  q: ContentReportQuery
): Promise<PagedResult<ContentReportDto>> {
  return apiPage<ContentReportDto>('/api/content-reports', {
    query: reportQuery(q),
    fallback: 'Failed to load reports.',
    context: 'getContentReportsPage',
  });
}

/** How many cases of a status are in the admin queue (one row, `PerPage=1`). */
export async function countContentReports(status: number): Promise<number> {
  const page = await getContentReportsPage({
    view: ContentReportView.Queue,
    status,
    page: 1,
    perPage: 1,
  });
  return page.totalItems;
}
