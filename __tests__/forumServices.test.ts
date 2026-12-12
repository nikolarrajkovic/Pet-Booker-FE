/**
 * The forum services against the API contract (backend docs/forum.md, docs/community/forum.md
 * §6.2): the query names (the server ignores an unknown key, so a renamed one would return
 * unfiltered rows), the bodies, and the photo rules of an edit.
 */
import {
  ForumCategory,
  ForumTopicSort,
  ForumTopicView,
  countMyTopicsWithNewReplies,
  createForumReply,
  createForumTopic,
  deleteForumReply,
  deleteForumTopic,
  getForumRepliesPage,
  getForumTopicsPage,
  markForumTopicRead,
  updateForumReply,
  updateForumTopic,
  type ForumPhotoDto,
  type ForumTopicDraft,
} from '../services/forum';

jest.mock('../services/token-storage', () => ({
  getAccessToken: jest.fn(async () => 'h.eyJpYXQiOjB9.s'),
  getRefreshToken: jest.fn(async () => 'r'),
  saveTokens: jest.fn(),
  clearTokens: jest.fn(),
}));

const mockUpload = jest.fn(async (files: { uri: string }[], _max?: number) =>
  files.map((f, i) => ({
    id: String(900 + i),
    src: `/files/${f.uri}.jpg`,
    originalName: `${f.uri}.jpg`,
    contentType: 1,
    mimeType: 'image/jpeg',
    sizeBytes: 1,
  }))
);
jest.mock('../services/files', () => ({
  ...jest.requireActual('../services/files'),
  uploadFilesInBatches: (files: { uri: string }[], max?: number) => mockUpload(files, max),
}));

type Call = { url: URL; method: string; body: any };
let calls: Call[] = [];

beforeEach(() => {
  process.env.EXPO_PUBLIC_API_BASE_URL = 'http://api.test';
  calls = [];
  mockUpload.mockClear();
  global.fetch = jest.fn(async (url: string, init?: RequestInit) => {
    calls.push({
      url: new URL(url),
      method: init?.method ?? 'GET',
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
    });
    return new Response(JSON.stringify({ items: [], totalItems: 3, id: 5 }), { status: 200 });
  }) as unknown as typeof fetch;
});

const last = () => calls[calls.length - 1];
const params = (call: Call) => Object.fromEntries(call.url.searchParams.entries());

const kept = (id: number): ForumPhotoDto => ({
  id,
  src: `/files/k${id}.jpg`,
  fileUploadId: 100 + id,
  isSelected: id === 1,
  alt: '',
  name: `k${id}.jpg`,
});

const draft = (over: Partial<ForumTopicDraft> = {}): ForumTopicDraft => ({
  category: ForumCategory.Training,
  title: '  Leash training  ',
  body: '  How did you teach your dog?  ',
  photos: [],
  photosChanged: false,
  ...over,
});

describe('topic searches', () => {
  it('sends every filter under its API name', async () => {
    await getForumTopicsPage({
      view: ForumTopicView.Mine,
      category: ForumCategory.Health,
      sort: ForumTopicSort.Top,
      query: '  šetnja ',
      hasUnreadReplies: true,
      page: 2,
      perPage: 20,
    });
    expect(last().url.pathname).toBe('/api/forum-topics');
    expect(params(last())).toEqual({
      View: '1',
      Category: '3',
      Sort: '2',
      Query: 'šetnja',
      HasUnreadReplies: 'true',
      Page: '2',
      PerPage: '20',
    });
  });

  it('leaves out what is not chosen, but keeps the first category (0)', async () => {
    await getForumTopicsPage({ category: ForumCategory.Dogs, query: '  ' });
    expect(params(last())).toEqual({ Category: '0', Page: '1', PerPage: '20' });
  });

  it('counts the caller’s topics with new replies through one row of My topics', async () => {
    expect(await countMyTopicsWithNewReplies()).toBe(3);
    expect(params(last())).toEqual({
      View: '1',
      HasUnreadReplies: 'true',
      Page: '1',
      PerPage: '1',
    });
  });

  it('pages a topic’s replies by its id, in the asked order', async () => {
    await getForumRepliesPage(7, { order: 1, page: 3 });
    expect(last().url.pathname).toBe('/api/forum-replies');
    expect(params(last())).toEqual({ ForumTopicId: '7', Order: '1', Page: '3', PerPage: '20' });
  });
});

describe('topic writes', () => {
  it('uploads the picked photos first and marks the first one as the thumbnail', async () => {
    await createForumTopic(
      draft({
        photos: [
          { kind: 'local', uri: 'a', sizeBytes: 10 },
          { kind: 'local', uri: 'b', sizeBytes: 10 },
        ],
        photosChanged: true,
      })
    );
    expect(mockUpload).toHaveBeenCalledTimes(1);
    expect(last().method).toBe('POST');
    expect(last().body).toEqual({
      category: ForumCategory.Training,
      title: 'Leash training',
      body: 'How did you teach your dog?',
      clearPhotos: false,
      photos: [
        { id: 0, src: '/files/a.jpg', fileUploadId: 900, isSelected: true, alt: '', name: 'a.jpg' },
        {
          id: 0,
          src: '/files/b.jpg',
          fileUploadId: 901,
          isSelected: false,
          alt: '',
          name: 'b.jpg',
        },
      ],
    });
  });

  it('sends photos: [] for an edit that left the photos alone, and uploads nothing', async () => {
    await updateForumTopic(5, draft({ photos: [{ kind: 'kept', photo: kept(1) }] }));
    expect(mockUpload).not.toHaveBeenCalled();
    expect(last().url.pathname).toBe('/api/forum-topics/5');
    expect(last().method).toBe('PUT');
    expect(last().body).toMatchObject({ photos: [], clearPhotos: false });
  });

  it('clears every photo with clearPhotos, and sends the whole new set otherwise', async () => {
    await updateForumTopic(5, draft({ photos: [], photosChanged: true }));
    expect(last().body).toMatchObject({ photos: [], clearPhotos: true });

    await updateForumTopic(
      5,
      draft({
        photos: [
          { kind: 'kept', photo: kept(2) },
          { kind: 'local', uri: 'c', sizeBytes: 10 },
        ],
        photosChanged: true,
      })
    );
    expect(last().body.photos).toEqual([
      { id: 2, src: '/files/k2.jpg', fileUploadId: 102, isSelected: true, alt: '', name: 'k2.jpg' },
      { id: 0, src: '/files/c.jpg', fileUploadId: 900, isSelected: false, alt: '', name: 'c.jpg' },
    ]);
    expect(last().body.clearPhotos).toBe(false);
  });

  it('deletes and marks read at their routes', async () => {
    await deleteForumTopic(5);
    expect([last().method, last().url.pathname]).toEqual(['DELETE', '/api/forum-topics/5']);
    await markForumTopicRead(5);
    expect([last().method, last().url.pathname]).toEqual(['POST', '/api/forum-topics/5/read']);
  });
});

describe('reply writes', () => {
  it('posts, edits (keeping the topic) and deletes replies with trimmed text', async () => {
    await createForumReply(7, '  Thanks!  ');
    expect([last().method, last().url.pathname]).toEqual(['POST', '/api/forum-replies']);
    expect(last().body).toEqual({ forumTopicId: 7, body: 'Thanks!' });

    await updateForumReply(31, 7, ' Edited ');
    expect([last().method, last().url.pathname]).toEqual(['PUT', '/api/forum-replies/31']);
    expect(last().body).toEqual({ forumTopicId: 7, body: 'Edited' });

    await deleteForumReply(31);
    expect([last().method, last().url.pathname]).toEqual(['DELETE', '/api/forum-replies/31']);
  });
});
