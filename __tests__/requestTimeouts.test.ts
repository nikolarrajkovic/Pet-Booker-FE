/**
 * Request limits and a session that is gone (backend review 2026-12-16, T16). No request had a
 * timeout, so a server that never answered left a screen spinning for good and a stalled refresh
 * froze every call behind it; and a signed-in screen whose tokens were gone called the API as a
 * guest instead of ending the session.
 */
import {
  ApiError,
  REQUEST_TIMEOUT_MS,
  UPLOAD_TIMEOUT_MS,
  apiAuthFetch,
  apiFetch,
  registerSessionExpiredHandler,
  registerSignedInProbe,
} from '../services/http';
import { REFRESH_TIMEOUT_MS, refreshSession, SessionEndedError } from '../services/session';
import { beginSession } from '../services/begin-session';
import { cacheKey, fetchInto, peek } from '../services/cache';

const mockStore = new Map<string, string>();
jest.mock('../services/token-storage', () => ({
  getAccessToken: jest.fn(async () => mockStore.get('access') ?? null),
  getRefreshToken: jest.fn(async () => mockStore.get('refresh') ?? null),
  saveTokens: jest.fn(async (access: string, refresh?: string) => {
    mockStore.set('access', access);
    if (refresh) mockStore.set('refresh', refresh);
  }),
  clearTokens: jest.fn(async () => mockStore.clear()),
}));

const mockRefreshAccessToken = jest.fn();
jest.mock('../services/auth', () => ({
  refreshAccessToken: (token: string) => mockRefreshAccessToken(token),
}));

// A server that accepts the request and never answers; it gives up only when aborted.
function hangingFetch() {
  return jest.fn(
    (_url: string, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      })
  );
}

const realFetch = global.fetch;
const sessionEnded = jest.fn();

beforeEach(() => {
  mockStore.clear();
  mockRefreshAccessToken.mockReset();
  sessionEnded.mockReset();
  registerSessionExpiredHandler(sessionEnded);
  registerSignedInProbe(() => false);
  process.env.EXPO_PUBLIC_API_BASE_URL = 'http://api.test';
});

afterEach(() => {
  jest.useRealTimers();
  global.fetch = realFetch;
});

describe('apiFetch', () => {
  it('gives up on a request the server never answers, as a network failure', async () => {
    jest.useFakeTimers();
    global.fetch = hangingFetch() as unknown as typeof fetch;

    const pending = apiFetch('http://api.test/api/services');
    const outcome = expect(pending).rejects.toMatchObject({ status: 0 });
    jest.advanceTimersByTime(REQUEST_TIMEOUT_MS);

    await outcome;
    await expect(pending).rejects.toBeInstanceOf(ApiError);
  });

  it('gives an upload longer', async () => {
    jest.useFakeTimers();
    global.fetch = hangingFetch() as unknown as typeof fetch;
    let settled = false;

    const pending = apiFetch('http://api.test/files', { method: 'POST', body: new FormData() });
    pending.catch(() => {}).finally(() => (settled = true));
    jest.advanceTimersByTime(REQUEST_TIMEOUT_MS);
    await Promise.resolve();
    expect(settled).toBe(false);

    jest.advanceTimersByTime(UPLOAD_TIMEOUT_MS - REQUEST_TIMEOUT_MS);
    await expect(pending).rejects.toMatchObject({ status: 0 });
  });

  it("passes a caller's own abort through, and an answer in time is returned", async () => {
    global.fetch = hangingFetch() as unknown as typeof fetch;
    const caller = new AbortController();
    const cancelled = apiFetch('http://api.test/api/services', { signal: caller.signal });
    caller.abort();
    await expect(cancelled).rejects.not.toBeInstanceOf(ApiError);

    global.fetch = jest.fn(
      async () => new Response('[]', { status: 200 })
    ) as unknown as typeof fetch;
    expect((await apiFetch('http://api.test/api/services')).status).toBe(200);
  });
});

describe('refreshSession', () => {
  it('stops waiting for a refresh that never finishes, keeping the session', async () => {
    jest.useFakeTimers();
    mockStore.set('refresh', 'r1');
    mockRefreshAccessToken.mockReturnValue(new Promise(() => {}));

    const pending = refreshSession();
    const outcome = expect(pending).rejects.toMatchObject({ status: 0 });
    await Promise.resolve();
    jest.advanceTimersByTime(REFRESH_TIMEOUT_MS);
    await outcome;

    expect(mockStore.get('refresh')).toBe('r1');
    expect(sessionEnded).not.toHaveBeenCalled();

    // The next caller starts a refresh of its own instead of joining the stuck one.
    jest.useRealTimers();
    mockRefreshAccessToken.mockResolvedValue({ accessToken: 'a2', refreshToken: 'r2' });
    await expect(refreshSession()).resolves.toBe('a2');
  });
});

describe('apiAuthFetch with no session left', () => {
  it('ends the session of a signed-in screen instead of calling as a guest', async () => {
    const fetchMock = jest.fn(async () => new Response('[]', { status: 200 }));
    global.fetch = fetchMock as unknown as typeof fetch;
    registerSignedInProbe(() => true);

    await expect(apiAuthFetch('http://api.test/api/bookings')).rejects.toBeInstanceOf(
      SessionEndedError
    );

    expect(sessionEnded).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('still lets a guest browse', async () => {
    const fetchMock = jest.fn(async () => new Response('[]', { status: 200 }));
    global.fetch = fetchMock as unknown as typeof fetch;

    expect((await apiAuthFetch('http://api.test/api/services')).status).toBe(200);
    expect(sessionEnded).not.toHaveBeenCalled();
  });
});

describe('beginSession', () => {
  it("empties what the guest's cache held, then stores the tokens", async () => {
    const key = cacheKey(['adoption', 'listing', 7]);
    await fetchInto(key, async () => ({ isMine: false, myRequest: null }));
    expect(peek(key)).toBeDefined();

    await beginSession('access', 'refresh');

    expect(peek(key)).toBeUndefined();
    expect(mockStore.get('access')).toBe('access');
  });
});
