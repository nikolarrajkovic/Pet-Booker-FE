import { test, expect, type Page } from '@playwright/test';
import { signIn, mockApi, open } from './mock-api';

/**
 * The forum screens (backend `docs/community/forum.md` §6.3, FE-F1): the list, an empty list, a
 * topic with replies, the member's own topic held for review, and the new-topic form. The forum
 * is dark in the apps, but every screen opens by its address, which is what these photograph.
 *
 * Every path a screen reads is answered explicitly, and the clock is fixed, because every card
 * and reply says how long ago it was written.
 */

const NOW = new Date('2026-12-10T12:00:00');

const member = (id: number, displayName: string) => ({ id, displayName, avatarUrl: null });
const ME = member(1, 'Test U.');
const ANA = member(3, 'Ana P.');
const MARKO = member(9, 'Marko J.');

const row = (over: Record<string, unknown> = {}) => ({
  id: 9,
  category: 5,
  title: 'How did you stop your dog pulling on the leash?',
  excerpt:
    'Our two-year-old mixed breed pulls on every walk. We tried a harness and treats. What worked for yours?',
  thumbnailSrc: null,
  author: ANA,
  isPinned: false,
  isLocked: false,
  isHidden: false,
  replyCount: 4,
  lastActivityAt: '2026-12-10T10:30:00Z',
  createdAt: '2026-12-09T08:00:00Z',
  isMine: false,
  unreadReplyCount: 0,
  ...over,
});

const TOPICS = [
  row({
    id: 2,
    category: 9,
    title: 'Welcome to the PetBooker forum: read this first',
    excerpt: 'Be kind, stay on topic, and use Adoption to find a home for an animal.',
    isPinned: true,
    isLocked: true,
    replyCount: 0,
    author: member(5, 'PetBooker T.'),
    lastActivityAt: '2026-12-01T09:00:00Z',
  }),
  row(),
  row({
    id: 11,
    category: 3,
    title: 'Our cat stopped eating after vaccination',
    excerpt: 'She is two days past her yearly shots and barely eats. Is that normal?',
    author: ME,
    isMine: true,
    replyCount: 3,
    unreadReplyCount: 2,
    lastActivityAt: '2026-12-10T11:40:00Z',
  }),
  row({
    id: 12,
    category: 7,
    title: 'Taking a dog by train from Belgrade to Novi Sad',
    excerpt: 'Which papers do I need, and does the dog need a ticket?',
    author: MARKO,
    replyCount: 1,
    lastActivityAt: '2026-12-08T17:00:00Z',
  }),
];

const topic = (over: Record<string, unknown> = {}) => ({
  ...row(),
  body: 'Our two-year-old mixed breed pulls on every walk. We tried a front-clip harness and treats, and it helps for five minutes. What worked for yours?',
  photos: [],
  hiddenSource: null,
  hiddenReason: null,
  editedAt: null,
  updatedAt: '2026-12-09T08:00:00Z',
  canReply: true,
  canEdit: false,
  ...over,
});

const reply = (over: Record<string, unknown> = {}) => ({
  id: 31,
  forumTopicId: 9,
  body: 'Stop and stand still every time the leash goes tight. It took us two weeks, but it works.',
  author: MARKO,
  isHidden: false,
  hiddenSource: null,
  hiddenReason: null,
  editedAt: null,
  createdAt: '2026-12-09T09:00:00Z',
  updatedAt: '2026-12-09T09:00:00Z',
  isMine: false,
  canEdit: false,
  ...over,
});

const REPLIES = [
  reply(),
  reply({
    id: 32,
    body: 'A trainer showed us the turn-around: change direction whenever he pulls. Short sessions first.',
    author: member(14, 'Jelena S.'),
    createdAt: '2026-12-09T15:20:00Z',
  }),
  reply({
    id: 33,
    body: 'Thank you both, we will try standing still this week.',
    author: ANA,
    createdAt: '2026-12-10T10:30:00Z',
    editedAt: '2026-12-10T10:35:00Z',
  }),
];

const page = (items: unknown[]) => ({
  items,
  totalItems: items.length,
  totalPages: 1,
  currentPage: 1,
  itemsPerPage: 20,
  hasNextPage: false,
});

/** The routes every forum screen reads, on top of the shared mock. */
const FORUM_ROUTES = {
  '/api/forum-topics': page(TOPICS),
  '/api/forum-topics/9': topic(),
  '/api/forum-replies': page(REPLIES),
  '/api/community-guidelines': {
    currentVersion: '2026-12-01',
    acceptedVersion: '2026-12-01',
    mustAccept: false,
  },
};

async function shoot(
  pageObj: Page,
  name: string,
  projectName: string,
  path: string,
  overrides: Record<string, unknown> = {}
) {
  await pageObj.clock.setFixedTime(NOW);
  await signIn(pageObj);
  await mockApi(pageObj, { ...FORUM_ROUTES, ...overrides });
  await open(pageObj, path);
  await expect(pageObj).toHaveScreenshot(`${name}-${projectName}.png`, { fullPage: true });
}

test.describe('forum', () => {
  test('forum list', async ({ page: p }, info) => {
    await shoot(p, 'forum-list', info.project.name, '/community/forum');
  });

  test('forum list empty', async ({ page: p }, info) => {
    await shoot(p, 'forum-list-empty', info.project.name, '/community/forum?category=10', {
      '/api/forum-topics': page([]),
    });
  });

  test('forum topic', async ({ page: p }, info) => {
    await shoot(p, 'forum-topic', info.project.name, '/community/forum/9');
  });

  test('forum topic, held for review', async ({ page: p }, info) => {
    await shoot(p, 'forum-topic-held', info.project.name, '/community/forum/9', {
      '/api/forum-topics/9': topic({
        author: ME,
        isMine: true,
        canEdit: true,
        isHidden: true,
        hiddenSource: 2,
        title: 'Puppies looking for a home',
        body: 'Our dog had four puppies and we are looking for good homes for them.',
        replyCount: 0,
      }),
      // A held topic is its author's alone, so nobody has replied to it.
      '/api/forum-replies': page([]),
    });
  });

  test('forum new topic', async ({ page: p }, info) => {
    await shoot(p, 'forum-new', info.project.name, '/community/forum/new?category=0');
  });
});

/** An admin session, so the topic page offers the moderator's actions (FE-F2). */
const ADMIN_ME = {
  id: 1,
  userName: 'admin',
  firstName: 'Admin',
  lastName: 'PetBooker',
  email: 'admin@example.com',
  emailConfirmed: true,
  roles: ['Admin'],
  groups: ['Admin'],
  phone: '',
  serviceProviderId: null,
  providerProfileId: 0,
  preferredLanguage: 'en',
  preferredCurrency: 'RSD',
};

/**
 * A moderator on a member's topic (backend docs/forum.md "Reports and moderation", FE-F2): the
 * topic's menu with Hide, Pin, Lock and Remove, and the reason prompt a hide asks for.
 */
test.describe('forum moderation', () => {
  async function openAdminTopic(p: Page) {
    await p.clock.setFixedTime(NOW);
    await signIn(p);
    await mockApi(p, {
      ...FORUM_ROUTES,
      '/auth/me': ADMIN_ME,
      '/api/forum-topics/9': topic({ isPinned: true }),
    });
    await open(p, '/community/forum/9');
    await expect(p.getByText('Pinned to the top of the forum.')).toBeVisible();
    await p.getByLabel('More actions').first().click();
    await expect(p.getByText('Lock replies')).toBeVisible();
  }

  test('forum topic, the admin menu', async ({ page: p }, info) => {
    await openAdminTopic(p);
    await expect(p).toHaveScreenshot(`forum-admin-menu-${info.project.name}.png`);
  });

  test('forum topic, the hide prompt', async ({ page: p }, info) => {
    await openAdminTopic(p);
    await p.getByText('Hide', { exact: true }).click();
    await p.getByLabel('Hide this topic').fill('Selling animals is not allowed on the forum.');
    await expect(p).toHaveScreenshot(`forum-admin-hide-${info.project.name}.png`);
  });
});

/** 360 px, the narrowest phone the design is checked at (mobile project only). */
test.describe('forum at 360 px', () => {
  test.use({ viewport: { width: 360, height: 640 } });
  for (const [name, path] of [
    ['forum-list-360', '/community/forum'],
    ['forum-topic-360', '/community/forum/9'],
    ['forum-new-360', '/community/forum/new?category=0'],
  ] as const) {
    test(name, async ({ page: p }, info) => {
      test.skip(info.project.name !== 'mobile', 'phone widths only');
      await shoot(p, name, info.project.name, path);
    });
  }
});
