/**
 * The moderation services against the API contract (backend docs/community/forum.md §3, BE-M1,
 * BE-M2): bodies, paths and the query names (an unknown key is ignored by the server).
 */
import {
  CommunityContentType,
  ContentReportReason,
  ContentReportStatus,
  ContentReportView,
  countContentReports,
  getContentReportsPage,
  reportContent,
} from '../services/content-reports';
import { blockUser, getBlockedUsersPage, unblockUser } from '../services/user-blocks';
import {
  COMMUNITY_GUIDELINES_VERSION,
  acceptCommunityGuidelines,
  getCommunityGuidelinesStatus,
} from '../services/community-guidelines';
import { resourceForPath } from '../services/cache';

jest.mock('../services/token-storage', () => ({
  getAccessToken: jest.fn(async () => 'h.eyJpYXQiOjB9.s'),
  getRefreshToken: jest.fn(async () => 'r'),
  saveTokens: jest.fn(),
  clearTokens: jest.fn(),
}));

type Call = { url: URL; method: string; body: any };
let calls: Call[] = [];

beforeEach(() => {
  process.env.EXPO_PUBLIC_API_BASE_URL = 'http://api.test';
  calls = [];
  global.fetch = jest.fn(async (url: string, init?: RequestInit) => {
    calls.push({
      url: new URL(url),
      method: init?.method ?? 'GET',
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
    });
    const status = init?.method === 'DELETE' ? 204 : 200;
    return new Response(status === 204 ? null : JSON.stringify({ items: [], totalItems: 7 }), {
      status,
    });
  }) as unknown as typeof fetch;
});

const last = () => calls[calls.length - 1];

it('files a report with the trimmed details, or null', async () => {
  await reportContent({
    targetType: CommunityContentType.AdoptionListing,
    targetId: 12,
    reason: ContentReportReason.Other,
    details: '  Asks for a fee  ',
  });
  expect(last().method).toBe('POST');
  expect(last().url.pathname).toBe('/api/content-reports');
  expect(last().body).toEqual({
    targetType: 0,
    targetId: 12,
    reason: 6,
    details: 'Asks for a fee',
  });

  await reportContent({ targetType: 1, targetId: 3, reason: 0, details: '  ' });
  expect(last().body.details).toBeNull();
});

it('searches and counts reports by the API names', async () => {
  await getContentReportsPage({
    view: ContentReportView.All,
    targetType: 0,
    targetId: 12,
    page: 2,
  });
  expect(Object.fromEntries(last().url.searchParams)).toEqual({
    View: '2',
    TargetType: '0',
    TargetId: '12',
    Page: '2',
    PerPage: '20',
  });

  expect(await countContentReports(ContentReportStatus.Open)).toBe(7);
  expect(Object.fromEntries(last().url.searchParams)).toMatchObject({
    View: '1',
    Status: '0',
    PerPage: '1',
  });
});

it('blocks, lists and unblocks members', async () => {
  await blockUser(9);
  expect(last()).toMatchObject({ method: 'POST', body: { blockedUserId: 9 } });
  expect(last().url.pathname).toBe('/api/user-blocks');

  await getBlockedUsersPage(1);
  expect(last().url.searchParams.get('Page')).toBe('1');

  await unblockUser(5);
  expect(last().method).toBe('DELETE');
  expect(last().url.pathname).toBe('/api/user-blocks/5');
});

it("reads the guidelines status and accepts the app's own version", async () => {
  await getCommunityGuidelinesStatus();
  expect(last().url.pathname).toBe('/api/community-guidelines');
  await acceptCommunityGuidelines();
  expect(last().url.pathname).toBe('/api/community-guidelines/accept');
  expect(last().body).toEqual({ version: COMMUNITY_GUIDELINES_VERSION });
});

it('maps the moderation writes to their cache resources', () => {
  expect(resourceForPath('/api/content-reports')).toBe('content-reports');
  expect(resourceForPath('/admin/content-reports/5/resolve')).toBe('content-reports');
  expect(resourceForPath('/api/user-blocks/5')).toBe('user-blocks');
  expect(resourceForPath('/api/community-guidelines/accept')).toBe('community-guidelines');
});

it('refreshes adoption requests after a block, which closes the open ones (FE-A7)', () => {
  const { invalidate, subscribeResource } = jest.requireActual('../services/cache');
  const heard: string[] = [];
  const offs = ['adoption-requests', 'adoption-listings'].map((r) =>
    subscribeResource(r, () => heard.push(r))
  );
  invalidate('user-blocks');
  offs.forEach((off: () => void) => off());
  expect(heard).toEqual(expect.arrayContaining(['adoption-requests', 'adoption-listings']));
});
