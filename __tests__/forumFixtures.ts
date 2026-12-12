import {
  ForumCategory,
  type ForumReplyDto,
  type ForumTopicDto,
  type ForumTopicListItemDto,
} from '../services/forum';

/** Forum rows as the API returns them (backend docs/forum.md), for the screen tests. */

export const topicRow = (over: Partial<ForumTopicListItemDto> = {}): ForumTopicListItemDto => ({
  id: 9,
  category: ForumCategory.Dogs,
  title: 'Leash training tips',
  excerpt: 'How did you teach your dog to walk calmly?',
  thumbnailSrc: null,
  author: { id: 7, displayName: 'Ana P.', avatarUrl: null },
  isPinned: false,
  isLocked: false,
  isHidden: false,
  replyCount: 2,
  lastActivityAt: new Date().toISOString(),
  createdAt: new Date().toISOString(),
  isMine: false,
  unreadReplyCount: 0,
  ...over,
});

export const topicFixture = (over: Partial<ForumTopicDto> = {}): ForumTopicDto => ({
  id: 9,
  category: ForumCategory.Dogs,
  title: 'Leash training tips',
  body: 'How did you teach your dog to walk calmly on the leash?',
  photos: [],
  author: { id: 8, displayName: 'Ana P.', avatarUrl: null },
  isPinned: false,
  isLocked: false,
  isHidden: false,
  hiddenSource: null,
  hiddenReason: null,
  replyCount: 1,
  lastActivityAt: new Date().toISOString(),
  editedAt: null,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  isMine: false,
  canReply: true,
  canEdit: false,
  unreadReplyCount: 0,
  ...over,
});

export const replyFixture = (over: Partial<ForumReplyDto> = {}): ForumReplyDto => ({
  id: 31,
  forumTopicId: 9,
  body: 'Treats and patience, every day.',
  author: { id: 12, displayName: 'Marko J.', avatarUrl: null },
  isHidden: false,
  hiddenSource: null,
  hiddenReason: null,
  editedAt: null,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  isMine: false,
  canEdit: false,
  ...over,
});
