import { apiJson, apiPage, apiVoid, type PagedResult } from './http';
import { uploadFilesInBatches, type UploadedFile } from './files';

/**
 * The Community forum. The screens are designed in the backend repository at
 * `docs/community/forum.md` §6 (FE-F1), against the API built in BE-F1 (backend `docs/forum.md`
 * has the as-built routes and fields); a mismatch with that contract is a bug here. Field names and
 * numbers are the contract's, camelCased.
 *
 * The API decides every rule: the limits mirrored below are pre-checks only, so a drift means the
 * server's own message appears on submit instead of before it (HARDCODED_VALUES.md).
 */

const TOPICS = '/api/forum-topics';
const REPLIES = '/api/forum-replies';

// ── Enums (append-only ints, forum.md §2.1, §3.2) ────────────────────────────────────────────

export const ForumCategory = {
  Dogs: 0,
  Cats: 1,
  SmallPets: 2,
  Health: 3,
  Nutrition: 4,
  Training: 5,
  AdoptionStories: 6,
  TravelAndDocuments: 7,
  Recommendations: 8,
  OffTopic: 9,
  BirdsAndExotics: 10,
} as const;
export type ForumCategoryValue = (typeof ForumCategory)[keyof typeof ForumCategory];

/** Every category, in the order the chips show them. */
export const FORUM_CATEGORIES: readonly ForumCategoryValue[] = Object.values(ForumCategory);

/** Categories where people may be looking for a home for an animal: the form points them to Adoption. */
export const ADOPTION_HINT_CATEGORIES: readonly number[] = [
  ForumCategory.Dogs,
  ForumCategory.Cats,
  ForumCategory.SmallPets,
  ForumCategory.BirdsAndExotics,
];

/** Whose topics a search returns: every topic the caller can see, or the caller's own. */
export const ForumTopicView = { All: 0, Mine: 1 } as const;
export type ForumTopicViewValue = (typeof ForumTopicView)[keyof typeof ForumTopicView];

/** The order of the topic list. Pinned topics lead every one. */
export const ForumTopicSort = { Active: 0, Newest: 1, Top: 2 } as const;
export type ForumTopicSortValue = (typeof ForumTopicSort)[keyof typeof ForumTopicSort];

/** Who hid a post. The forum's own: a moderator, or the content filter's hold for review. */
export const ContentHiddenSource = { Moderator: 0, CommunityReports: 1, ContentFilter: 2 } as const;
export type ContentHiddenSourceValue =
  (typeof ContentHiddenSource)[keyof typeof ContentHiddenSource];

// ── Mirrored limits (pre-checks only; HARDCODED_VALUES.md) ──────────────────────────────────

export const FORUM_TITLE_MIN = 5;
export const FORUM_TITLE_MAX = 150;
export const FORUM_BODY_MIN = 10;
export const FORUM_BODY_MAX = 10000;
export const FORUM_REPLY_MIN = 2;
export const FORUM_REPLY_MAX = 5000;
export const FORUM_MAX_PHOTOS = 4;
export const FORUM_MAX_PHOTO_BYTES = 10 * 1024 * 1024;
/** One upload request stays under the API edge's 12 MB limit. */
export const FORUM_UPLOAD_BATCH_BYTES = 10 * 1024 * 1024;

// ── Read types (backend docs/forum.md, forum.md §3.1) ───────────────────────────────────────

/** forum.md's `CommunityMemberReadDto`: a display name and avatar, never a username or contact. */
export type ForumMember = { id: number; displayName: string; avatarUrl: string | null };

export type ForumPhotoDto = {
  id: number;
  src: string;
  fileUploadId: number | null;
  isSelected: boolean;
  alt: string;
  name: string;
};

/** A topic as a list row: an excerpt instead of the body, the first photo as a thumbnail. */
export type ForumTopicListItemDto = {
  id: number;
  category: number;
  title: string;
  excerpt: string;
  thumbnailSrc: string | null;
  /** null = a closed account ("Deleted member"). */
  author: ForumMember | null;
  isPinned: boolean;
  isLocked: boolean;
  /** Only the author and admins ever receive a hidden topic. */
  isHidden: boolean;
  replyCount: number;
  lastActivityAt: string;
  createdAt: string;
  isMine: boolean;
  /** The author's own topics only: replies by others since they last opened it. */
  unreadReplyCount: number;
};

export type ForumTopicDto = {
  id: number;
  category: number;
  title: string;
  body: string;
  photos: ForumPhotoDto[];
  author: ForumMember | null;
  isPinned: boolean;
  isLocked: boolean;
  isHidden: boolean;
  /** The author's and admins' only (null for anyone else). */
  hiddenSource: ContentHiddenSourceValue | null;
  hiddenReason: string | null;
  replyCount: number;
  lastActivityAt: string;
  editedAt: string | null;
  createdAt: string;
  updatedAt: string;
  isMine: boolean;
  /** False for guests and business logins, on a locked topic, and for a member its author blocked. */
  canReply: boolean;
  /** The author's own topic while it is neither hidden nor locked. */
  canEdit: boolean;
  unreadReplyCount: number;
};

export type ForumReplyDto = {
  id: number;
  forumTopicId: number;
  body: string;
  author: ForumMember | null;
  isHidden: boolean;
  hiddenSource: ContentHiddenSourceValue | null;
  hiddenReason: string | null;
  editedAt: string | null;
  createdAt: string;
  updatedAt: string;
  isMine: boolean;
  canEdit: boolean;
};

// ── Write types ─────────────────────────────────────────────────────────────────────────────

export type ForumPhotoWrite = {
  id: number;
  src: string;
  fileUploadId: number;
  isSelected: boolean;
  alt: string;
  name: string;
};

/** A photo as the form holds it: picked on this device (uploaded at submit), or already on the topic. */
export type TopicPhotoInput =
  | { kind: 'local'; uri: string; fileName?: string; sizeBytes?: number }
  | { kind: 'kept'; photo: ForumPhotoDto };

export type ForumTopicDraft = {
  category: number;
  title: string;
  body: string;
  photos: TopicPhotoInput[];
  /** false on an edit whose photo set did not change: the PUT then sends photos: []. */
  photosChanged: boolean;
};

// ── Reads ───────────────────────────────────────────────────────────────────────────────────

export type ForumTopicQuery = {
  /** Omitted = All. */
  view?: ForumTopicViewValue;
  category?: number;
  sort?: ForumTopicSortValue;
  /** The title, across Cyrillic and Latin; the server ignores fewer than two characters. */
  query?: string;
  /** With `view: Mine`: only topics with replies the author hasn't seen. */
  hasUnreadReplies?: boolean;
  page?: number;
  perPage?: number;
};

const topicQuery = (q: ForumTopicQuery) => ({
  View: q.view,
  Category: q.category,
  Sort: q.sort,
  Query: q.query?.trim() || undefined,
  HasUnreadReplies: q.hasUnreadReplies,
  Page: q.page ?? 1,
  PerPage: q.perPage ?? 20,
});

export function getForumTopicsPage(
  q: ForumTopicQuery
): Promise<PagedResult<ForumTopicListItemDto>> {
  return apiPage<ForumTopicListItemDto>(TOPICS, {
    query: topicQuery(q),
    fallback: 'Failed to load forum topics.',
    context: 'getForumTopicsPage',
  });
}

/** How many of the caller's topics have replies they haven't seen (the hub tile, My topics). */
export async function countMyTopicsWithNewReplies(): Promise<number> {
  const page = await apiPage<ForumTopicListItemDto>(TOPICS, {
    query: topicQuery({ view: ForumTopicView.Mine, hasUnreadReplies: true, page: 1, perPage: 1 }),
    fallback: 'Failed to count forum topics.',
    context: 'countMyTopicsWithNewReplies',
  });
  return page.totalItems;
}

export function getForumTopic(id: number): Promise<ForumTopicDto> {
  return apiJson<ForumTopicDto>(`${TOPICS}/${id}`, {
    fallback: 'Failed to load the topic.',
    context: 'getForumTopic',
  });
}

/** The order of a topic's replies: `SubmissionOrder` (0 oldest first, 1 newest first). */
export type ForumReplyOrder = 0 | 1;

export function getForumRepliesPage(
  topicId: number,
  q: { order?: ForumReplyOrder; page?: number; perPage?: number } = {}
): Promise<PagedResult<ForumReplyDto>> {
  return apiPage<ForumReplyDto>(REPLIES, {
    query: { ForumTopicId: topicId, Order: q.order, Page: q.page ?? 1, PerPage: q.perPage ?? 20 },
    fallback: 'Failed to load the replies.',
    context: 'getForumRepliesPage',
  });
}

// ── Writes ──────────────────────────────────────────────────────────────────────────────────

/**
 * The photos a write sends: `local` ones uploaded first (in batches under the edge's limit), `kept`
 * ones with their own row. The first is marked selected: it is the list row's thumbnail.
 */
async function photosForWrite(photos: TopicPhotoInput[]): Promise<ForumPhotoWrite[]> {
  const local = photos.filter(
    (p): p is Extract<TopicPhotoInput, { kind: 'local' }> => p.kind === 'local'
  );
  const uploaded: UploadedFile[] =
    local.length > 0
      ? await uploadFilesInBatches(
          local.map((p) => ({ uri: p.uri, fileName: p.fileName, sizeBytes: p.sizeBytes })),
          FORUM_UPLOAD_BATCH_BYTES
        )
      : [];

  let next = 0;
  return photos.map((photo, index): ForumPhotoWrite => {
    if (photo.kind === 'local') {
      const file = uploaded[next++];
      return {
        id: 0,
        src: file.src,
        fileUploadId: Number(file.id),
        isSelected: index === 0,
        alt: '',
        name: file.originalName ?? '',
      };
    }
    return {
      id: photo.photo.id,
      src: photo.photo.src,
      fileUploadId: photo.photo.fileUploadId ?? 0,
      isSelected: index === 0,
      alt: photo.photo.alt ?? '',
      name: photo.photo.name ?? '',
    };
  });
}

const topicBody = (draft: ForumTopicDraft, photos: ForumPhotoWrite[], clearPhotos = false) => ({
  category: draft.category,
  title: draft.title.trim(),
  body: draft.body.trim(),
  photos,
  clearPhotos,
});

/** Uploads the picked photos, then opens the topic. It may come back hidden, waiting for a moderator. */
export async function createForumTopic(draft: ForumTopicDraft): Promise<ForumTopicDto> {
  const photos = await photosForWrite(draft.photos);
  return apiJson<ForumTopicDto>(TOPICS, {
    method: 'POST',
    body: topicBody(draft, photos),
    fallback: 'Failed to post the topic.',
    context: 'createForumTopic',
  });
}

/**
 * Saves an edit. An unchanged photo set goes as `photos: []` (the server keeps it); every photo
 * removed goes as `photos: []` with `clearPhotos: true`.
 */
export async function updateForumTopic(id: number, draft: ForumTopicDraft): Promise<ForumTopicDto> {
  const cleared = draft.photosChanged && draft.photos.length === 0;
  const photos = draft.photosChanged && !cleared ? await photosForWrite(draft.photos) : [];
  return apiJson<ForumTopicDto>(`${TOPICS}/${id}`, {
    method: 'PUT',
    body: topicBody(draft, photos, cleared),
    fallback: 'Failed to save the topic.',
    context: 'updateForumTopic',
  });
}

/** Deletes the author's topic, with its replies and photos. */
export async function deleteForumTopic(id: number): Promise<void> {
  await apiVoid(`${TOPICS}/${id}`, {
    method: 'DELETE',
    fallback: 'Failed to delete the topic.',
    context: 'deleteForumTopic',
  });
}

/** The author opened their topic: its new replies are seen, and the next one notifies them again. */
export function markForumTopicRead(id: number): Promise<ForumTopicDto> {
  return apiJson<ForumTopicDto>(`${TOPICS}/${id}/read`, {
    method: 'POST',
    body: {},
    fallback: 'Failed to update the topic.',
    context: 'markForumTopicRead',
  });
}

/** Posts a reply. It may come back hidden, waiting for a moderator. */
export function createForumReply(topicId: number, body: string): Promise<ForumReplyDto> {
  return apiJson<ForumReplyDto>(REPLIES, {
    method: 'POST',
    body: { forumTopicId: topicId, body: body.trim() },
    fallback: 'Failed to post the reply.',
    context: 'createForumReply',
  });
}

export function updateForumReply(
  id: number,
  topicId: number,
  body: string
): Promise<ForumReplyDto> {
  return apiJson<ForumReplyDto>(`${REPLIES}/${id}`, {
    method: 'PUT',
    body: { forumTopicId: topicId, body: body.trim() },
    fallback: 'Failed to save the reply.',
    context: 'updateForumReply',
  });
}

export async function deleteForumReply(id: number): Promise<void> {
  await apiVoid(`${REPLIES}/${id}`, {
    method: 'DELETE',
    fallback: 'Failed to delete the reply.',
    context: 'deleteForumReply',
  });
}
