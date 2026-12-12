import {
  photosChanged,
  showsAdoptionHint,
  toTopicDraft,
  topicChanged,
  topicFormValues,
  validateReply,
  validateTopic,
} from '../screens/forum-screen/forumTopicForm';
import { hiddenNotice } from '../screens/forum-screen/forumFormat';
import { translate } from '../i18n';
import {
  ContentHiddenSource,
  ForumCategory,
  type ForumPhotoDto,
  type ForumTopicDto,
} from '../services/forum';

/** The topic form's pure rules (docs/community/forum.md §4.3, §6.3) and the hidden-post notice. */

const photo = (id: number, isSelected = false): ForumPhotoDto => ({
  id,
  src: `/files/${id}.jpg`,
  fileUploadId: 100 + id,
  isSelected,
  alt: '',
  name: '',
});

const topic = (over: Partial<ForumTopicDto> = {}): ForumTopicDto => ({
  id: 5,
  category: ForumCategory.Cats,
  title: 'Scratching furniture',
  body: 'What helped your cat stop scratching the sofa?',
  photos: [photo(1), photo(2, true)],
  author: { id: 7, displayName: 'Ana P.', avatarUrl: null },
  isPinned: false,
  isLocked: false,
  isHidden: false,
  hiddenSource: null,
  hiddenReason: null,
  replyCount: 0,
  lastActivityAt: '2026-12-10T10:00:00Z',
  editedAt: null,
  createdAt: '2026-12-10T10:00:00Z',
  updatedAt: '2026-12-10T10:00:00Z',
  isMine: true,
  canReply: true,
  canEdit: true,
  unreadReplyCount: 0,
  ...over,
});

const t = (key: any, params?: Record<string, string | number>) => translate('en', key, params);

describe('topic values', () => {
  it('starts empty, in the chosen category, and an edit starts from the topic, thumbnail first', () => {
    expect(topicFormValues(undefined, ForumCategory.Health)).toEqual({
      category: ForumCategory.Health,
      title: '',
      body: '',
      photos: [],
    });
    const values = topicFormValues(topic());
    expect(values.category).toBe(ForumCategory.Cats);
    expect(values.photos.map((p) => (p.kind === 'kept' ? p.photo.id : 0))).toEqual([2, 1]);
  });

  it('names each field the API would refuse, by the trimmed length', () => {
    expect(
      validateTopic({ category: null, title: ' Hi  ', body: 'short    ', photos: [] })
    ).toEqual({
      category: 'forum.errCategory',
      title: 'forum.errTitle',
      body: 'forum.errBody',
    });
    expect(validateTopic(topicFormValues(topic()))).toEqual({});
    expect(validateTopic({ ...topicFormValues(topic()), title: 'x'.repeat(151) })).toEqual({
      title: 'forum.errTitle',
    });
  });

  it('takes a reply of 2 to 5,000 characters', () => {
    expect(validateReply(' k ')).toBe('forum.errReply');
    expect(validateReply('ok')).toBeNull();
    expect(validateReply('x'.repeat(5001))).toBe('forum.errReply');
  });
});

describe('what an edit sends', () => {
  it('sees a photo removed, added or moved, and nothing else, as a change of photos', () => {
    const original = topic();
    const same = topicFormValues(original);
    expect(photosChanged(same, original)).toBe(false);
    expect(photosChanged({ ...same, photos: same.photos.slice(1) }, original)).toBe(true);
    expect(photosChanged({ ...same, photos: [...same.photos].reverse() }, original)).toBe(true);
    expect(
      photosChanged({ ...same, photos: [...same.photos, { kind: 'local', uri: 'x' }] }, original)
    ).toBe(true);
    expect(topicChanged({ ...same, title: ` ${original.title} ` }, original)).toBe(false);
    expect(topicChanged({ ...same, category: ForumCategory.Dogs }, original)).toBe(true);
  });

  it('builds the draft with trimmed text and whether the photos changed', () => {
    expect(
      toTopicDraft({ category: 4, title: ' Food ', body: ' Kibble or cooked? ', photos: [] })
    ).toEqual({
      category: 4,
      title: 'Food',
      body: 'Kibble or cooked?',
      photos: [],
      photosChanged: false,
    });
  });

  it('points people looking for a home for an animal to Adoption, under the animal categories only', () => {
    expect(showsAdoptionHint(ForumCategory.Dogs)).toBe(true);
    expect(showsAdoptionHint(ForumCategory.BirdsAndExotics)).toBe(true);
    expect(showsAdoptionHint(ForumCategory.Health)).toBe(false);
    expect(showsAdoptionHint(null)).toBe(false);
  });
});

describe('the hidden notice', () => {
  it('says why a post is hidden: a moderator with the reason, else waiting for review', () => {
    expect(hiddenNotice(t, topic())).toBeNull();
    expect(
      hiddenNotice(
        t,
        topic({ isHidden: true, hiddenSource: ContentHiddenSource.Moderator, hiddenReason: 'Spam' })
      )
    ).toBe('Hidden by a moderator. Reason: Spam');
    expect(
      hiddenNotice(t, topic({ isHidden: true, hiddenSource: ContentHiddenSource.ContentFilter }))
    ).toBe(t('forum.hiddenPendingReview'));
  });
});
