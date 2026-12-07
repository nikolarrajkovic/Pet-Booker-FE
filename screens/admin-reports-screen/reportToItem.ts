import type { Ionicons } from '@expo/vector-icons';
import type React from 'react';
import { formatShortDate } from '../../i18n/dates';
import {
  CommunityContentType,
  ContentReportResolution,
  ContentReportStatus,
  type ContentReportDto,
} from '../../services/content-reports';

type Locale = {
  t: (key: any, params?: Record<string, string | number>) => string;
  tPlural: (n: number, keys: { one: any; few: any; many: any }, params?: any) => string;
  tEnum: (name: any, value: number, fallback?: string) => string;
};

export type ReportTargetKind = 'topic' | 'reply' | 'listing' | 'request';

const KIND: Record<number, ReportTargetKind> = {
  [CommunityContentType.ForumTopic]: 'topic',
  [CommunityContentType.ForumReply]: 'reply',
  [CommunityContentType.AdoptionListing]: 'listing',
  [CommunityContentType.AdoptionRequest]: 'request',
};
const KIND_LABEL: Record<ReportTargetKind, string> = {
  topic: 'admin.reportTargetTopic',
  reply: 'admin.reportTargetReply',
  listing: 'admin.reportTargetListing',
  request: 'admin.reportTargetRequest',
};
const KIND_ICON: Record<ReportTargetKind, React.ComponentProps<typeof Ionicons>['name']> = {
  topic: 'chatbubbles-outline',
  reply: 'chatbubble-outline',
  listing: 'heart-outline',
  request: 'mail-outline',
};

/** A report case as the queue shows it. */
export type ReportItem = {
  id: number;
  report: ContentReportDto;
  kind: ReportTargetKind;
  kindLabel: string;
  kindIcon: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  excerpt: string;
  author: string;
  /** "Spam", "Animal cruelty" … one per reason in the case. */
  reasons: string[];
  count: number;
  /** "2 reports", in the reader's plural. */
  countLabel: string;
  automatic: boolean;
  priority: boolean;
  overdue: boolean;
  firstReported: string;
  isOpen: boolean;
  isHidden: boolean;
  isDeleted: boolean;
  /** "Hidden by Ana P. on Dec 4, 2026" for a decided case. */
  decided: string | null;
  /** Where View goes; null while the app has no page for that kind yet. */
  view: { name: string; params: Record<string, unknown> } | null;
  heldPhotos: string[];
  hasCruelty: boolean;
};

const REPORT_COUNT = {
  one: 'admin.reportCountOne',
  few: 'admin.reportCountFew',
  many: 'admin.reportCount',
};

const date = (iso: string | null | undefined) => {
  const d = iso ? new Date(iso) : null;
  return d && !Number.isNaN(d.getTime()) ? formatShortDate(d) : '';
};

/**
 * The page View opens per kind: a listing's page today; a topic (a reply's topic) and a request
 * once the forum (FE-F1) and the request page (FE-A5) exist.
 */
function viewOf(kind: ReportTargetKind, dto: ContentReportDto, routes: ReadonlySet<string>) {
  const target = dto.target;
  if (kind === 'listing' && routes.has('AdoptionListingDetail'))
    return { name: 'AdoptionListingDetail', params: { listingId: dto.targetId } };
  if (kind === 'request' && routes.has('AdoptionRequestDetail'))
    return { name: 'AdoptionRequestDetail', params: { requestId: dto.targetId } };
  const topicId = kind === 'topic' ? dto.targetId : target?.forumTopicId;
  if ((kind === 'topic' || kind === 'reply') && topicId && routes.has('ForumTopic'))
    return { name: 'ForumTopic', params: { topicId } };
  return null;
}

export function reportToItem(
  locale: Locale,
  dto: ContentReportDto,
  routes: ReadonlySet<string>
): ReportItem {
  const { t, tEnum } = locale;
  const kind = KIND[dto.targetType] ?? 'topic';
  const reasons = (dto.groupReasons.length ? dto.groupReasons : [dto.reason]).map((r) =>
    tEnum('contentReportReason', r, '')
  );
  const resolvedBy = dto.resolvedBy?.displayName ?? t('admin.reportSystem');
  const action =
    dto.status === ContentReportStatus.Dismissed
      ? t('admin.reportDecidedDismissed')
      : dto.resolution === ContentReportResolution.DeleteContent
        ? t('admin.reportDecidedDeleted')
        : t('admin.reportDecidedHidden');
  return {
    id: dto.id,
    report: dto,
    kind,
    kindLabel: t(KIND_LABEL[kind]),
    kindIcon: KIND_ICON[kind],
    title: dto.target?.title || t(KIND_LABEL[kind]),
    excerpt: dto.target?.excerpt ?? dto.contentSnapshot ?? '',
    author:
      dto.target?.author?.displayName ??
      dto.reportedUser?.displayName ??
      t('community.deletedMember'),
    reasons,
    count: Math.max(dto.groupReportCount, 1),
    countLabel: locale.tPlural(Math.max(dto.groupReportCount, 1), REPORT_COUNT),
    automatic: dto.isAutomatic,
    priority: dto.isPriority,
    overdue: dto.isOverdue,
    firstReported: date(dto.createdAt),
    isOpen: dto.status === ContentReportStatus.Open,
    isHidden: !!dto.target?.isHidden,
    isDeleted: !!dto.target?.isDeleted,
    decided:
      dto.status === ContentReportStatus.Open
        ? null
        : t('admin.reportDecidedBy', { action, name: resolvedBy, date: date(dto.resolvedAt) }),
    view: viewOf(kind, dto, routes),
    heldPhotos: dto.target?.heldPhotoSrcs ?? [],
    hasCruelty: (dto.groupReasons.length ? dto.groupReasons : [dto.reason]).includes(2),
  };
}
