/**
 * The forum's moderator calls against the API contract (backend docs/forum.md "Reports and
 * moderation", BE-F2): the path of each action, a trimmed reason for a hide or a removal, no body
 * for the rest, and no "keep evidence" (README D25).
 */
import {
  hideForumReply,
  hideForumTopic,
  lockForumTopic,
  pinForumTopic,
  removeForumReply,
  removeForumTopic,
  unhideForumReply,
  unhideForumTopic,
  unlockForumTopic,
  unpinForumTopic,
} from '../services/admin';

jest.mock('../services/token-storage', () => ({
  getAccessToken: jest.fn(async () => 'h.eyJpYXQiOjB9.s'),
  getRefreshToken: jest.fn(async () => 'r'),
  saveTokens: jest.fn(),
  clearTokens: jest.fn(),
}));

type Call = { path: string; method: string; body: unknown };
let calls: Call[] = [];

beforeEach(() => {
  process.env.EXPO_PUBLIC_API_BASE_URL = 'http://api.test';
  calls = [];
  global.fetch = jest.fn(async (url: string, init?: RequestInit) => {
    calls.push({
      path: new URL(url).pathname,
      method: init?.method ?? 'GET',
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
    });
    return new Response(JSON.stringify({ id: 1, action: 0 }), { status: 200 });
  }) as unknown as typeof fetch;
});

describe('forum moderation calls', () => {
  it('sends a hide and a removal with the trimmed reason, and nothing else', async () => {
    await hideForumTopic(9, '  Selling animals is not allowed.  ');
    await removeForumTopic(9, 'Breaks the community rules.');
    await hideForumReply(31, 'Shares a phone number.');
    await removeForumReply(31, 'Insults another member.');

    expect(calls).toEqual([
      {
        path: '/admin/forum-topics/9/hide',
        method: 'POST',
        body: { reason: 'Selling animals is not allowed.' },
      },
      {
        path: '/admin/forum-topics/9/remove',
        method: 'POST',
        body: { reason: 'Breaks the community rules.' },
      },
      {
        path: '/admin/forum-replies/31/hide',
        method: 'POST',
        body: { reason: 'Shares a phone number.' },
      },
      {
        path: '/admin/forum-replies/31/remove',
        method: 'POST',
        body: { reason: 'Insults another member.' },
      },
    ]);
  });

  it('sends unhide, pin, unpin, lock and unlock without a body', async () => {
    await unhideForumTopic(9);
    await pinForumTopic(9);
    await unpinForumTopic(9);
    await lockForumTopic(9);
    await unlockForumTopic(9);
    await unhideForumReply(31);

    expect(calls.map((c) => c.path)).toEqual([
      '/admin/forum-topics/9/unhide',
      '/admin/forum-topics/9/pin',
      '/admin/forum-topics/9/unpin',
      '/admin/forum-topics/9/lock',
      '/admin/forum-topics/9/unlock',
      '/admin/forum-replies/31/unhide',
    ]);
    expect(calls.every((c) => c.method === 'POST' && c.body === undefined)).toBe(true);
  });
});
