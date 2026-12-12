import type { TranslationKey } from '../../i18n';
import {
  ADOPTION_HINT_CATEGORIES,
  FORUM_BODY_MAX,
  FORUM_BODY_MIN,
  FORUM_REPLY_MAX,
  FORUM_REPLY_MIN,
  FORUM_TITLE_MAX,
  FORUM_TITLE_MIN,
  type ForumTopicDraft,
  type ForumTopicDto,
  type TopicPhotoInput,
} from '../../services/forum';

/**
 * The topic form's values, checks and the draft it sends (backend `docs/community/forum.md` §6.3,
 * FE-F1). Pure, so the rules are tested without a screen. The checks mirror the API's (§4.3) to
 * name a mistake under its field before sending; the API stays the judge.
 */

export type TopicFormValues = {
  category: number | null;
  title: string;
  body: string;
  photos: TopicPhotoInput[];
};

export type TopicField = 'category' | 'title' | 'body';

/** A new topic (in the chosen category, when the list had one), or the topic being edited. */
export function topicFormValues(topic?: ForumTopicDto, category?: number | null): TopicFormValues {
  if (topic) {
    const photos = [...topic.photos]
      .sort((a, b) => Number(b.isSelected) - Number(a.isSelected))
      .map((photo): TopicPhotoInput => ({ kind: 'kept', photo }));
    return { category: topic.category, title: topic.title, body: topic.body, photos };
  }
  return { category: category ?? null, title: '', body: '', photos: [] };
}

export function validateTopic(v: TopicFormValues): Partial<Record<TopicField, TranslationKey>> {
  const errors: Partial<Record<TopicField, TranslationKey>> = {};
  if (v.category == null) errors.category = 'forum.errCategory';
  const title = v.title.trim().length;
  if (title < FORUM_TITLE_MIN || title > FORUM_TITLE_MAX) errors.title = 'forum.errTitle';
  const body = v.body.trim().length;
  if (body < FORUM_BODY_MIN || body > FORUM_BODY_MAX) errors.body = 'forum.errBody';
  return errors;
}

export function validateReply(body: string): TranslationKey | null {
  const n = body.trim().length;
  return n < FORUM_REPLY_MIN || n > FORUM_REPLY_MAX ? 'forum.errReply' : null;
}

const photoKey = (p: TopicPhotoInput) =>
  p.kind === 'kept' ? `kept:${p.photo.id}` : `local:${p.uri}`;

/** Whether the photo set (which photos, in which order) differs from the topic's. */
export function photosChanged(values: TopicFormValues, original?: ForumTopicDto): boolean {
  if (!original) return values.photos.length > 0;
  const before = topicFormValues(original).photos.map(photoKey);
  const after = values.photos.map(photoKey);
  return before.length !== after.length || before.some((key, i) => key !== after[i]);
}

/** Whether the form differs from the topic it edits (Save stays off until something does). */
export function topicChanged(values: TopicFormValues, original: ForumTopicDto): boolean {
  return (
    values.category !== original.category ||
    values.title.trim() !== original.title ||
    values.body.trim() !== original.body ||
    photosChanged(values, original)
  );
}

export function toTopicDraft(values: TopicFormValues, original?: ForumTopicDto): ForumTopicDraft {
  return {
    category: values.category ?? 0,
    title: values.title.trim(),
    body: values.body.trim(),
    photos: values.photos,
    photosChanged: photosChanged(values, original),
  };
}

/** Under a category where people may look for a home for an animal, the form points to Adoption. */
export const showsAdoptionHint = (category: number | null) =>
  category != null && ADOPTION_HINT_CATEGORIES.includes(category);

/** "N characters left" appears once the text is this close to its limit. */
export const counterFrom = (max: number) => Math.round(max * 0.9);
