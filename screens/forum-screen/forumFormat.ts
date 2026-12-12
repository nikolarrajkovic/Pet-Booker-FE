import type { TranslationKey } from '../../i18n';
import {
  ContentHiddenSource,
  ForumCategory,
  type ForumReplyDto,
  type ForumTopicDto,
} from '../../services/forum';

type Translate = (key: TranslationKey, params?: Record<string, string | number>) => string;

/** "3 replies", counted in the reader's language. */
export const REPLY_COUNT = {
  one: 'forum.repliesOne',
  few: 'forum.repliesFew',
  many: 'forum.replies',
} as const;

/** "2 new", on the author's own topics. */
export const NEW_REPLY_COUNT = {
  one: 'forum.newRepliesOne',
  few: 'forum.newRepliesFew',
  many: 'forum.newReplies',
} as const;

/** "2 topics with new replies", the Community hub's forum card. */
export const NEW_TOPIC_REPLIES = {
  one: 'forum.topicsWithNewRepliesOne',
  few: 'forum.topicsWithNewRepliesFew',
  many: 'forum.topicsWithNewReplies',
} as const;

/**
 * Why a post is hidden, as its author or an admin reads it (only they ever receive one): a
 * moderator's hide with the reason, or a hold until a moderator reviews it (the filter's or, from
 * BE-F2, reports'). Null for a visible post.
 */
export function hiddenNotice(
  t: Translate,
  post: Pick<ForumTopicDto | ForumReplyDto, 'isHidden' | 'hiddenSource' | 'hiddenReason'>
): string | null {
  if (!post.isHidden) return null;
  if (post.hiddenSource === ContentHiddenSource.Moderator) {
    return post.hiddenReason?.trim()
      ? t('forum.hiddenByModerator', { reason: post.hiddenReason.trim() })
      : t('forum.hiddenByModeratorNoReason');
  }
  return t('forum.hiddenPendingReview');
}

/** A health question gets the "this doesn't replace a vet" line. */
export const isHealthCategory = (category: number | null | undefined) =>
  category === ForumCategory.Health;
