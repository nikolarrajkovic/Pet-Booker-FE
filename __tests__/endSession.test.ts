/**
 * Signing out (services/end-session.ts). The device's push row has to be retired while the
 * session still exists: it used to be attempted after the tokens were cleared, went out with no
 * token and was refused, so the previous account's notifications kept arriving on the handset
 * (backend review 2026-12-16, §1 #7).
 */
import { endSession } from '../services/end-session';

const calls: string[] = [];
const mockUnregister = jest.fn();
const mockLogout = jest.fn();

jest.mock('../services/session', () => ({
  getValidAccessToken: jest.fn(async () => {
    calls.push('renew');
    return 'access';
  }),
}));
jest.mock('../services/push-registration', () => ({
  unregisterPushDevice: (...args: unknown[]) => mockUnregister(...args),
}));
jest.mock('../services/auth', () => ({
  logout: (...args: unknown[]) => mockLogout(...args),
}));
jest.mock('../services/token-storage', () => ({
  getRefreshToken: jest.fn(async () => 'refresh-1'),
  clearTokens: jest.fn(async () => {
    calls.push('clearTokens');
  }),
}));

describe('endSession', () => {
  beforeEach(() => {
    calls.length = 0;
    mockUnregister.mockReset().mockImplementation(async () => {
      calls.push('unregister');
    });
    mockLogout.mockReset().mockImplementation(async () => {
      calls.push('logout');
    });
  });

  it('retires the device, then ends the session, then forgets the tokens', async () => {
    await endSession(7);

    expect(calls).toEqual(['renew', 'unregister', 'logout', 'clearTokens']);
    expect(mockUnregister).toHaveBeenCalledWith(7);
    expect(mockLogout).toHaveBeenCalledWith('refresh-1');
  });

  it('has no device to retire for a session without a user (a managed partner)', async () => {
    await endSession(null);

    expect(mockUnregister).not.toHaveBeenCalled();
    expect(calls).toEqual(['renew', 'logout', 'clearTokens']);
  });

  it('still signs out when the server calls fail', async () => {
    mockUnregister.mockRejectedValue(new Error('offline'));

    await expect(endSession(7)).resolves.toBeUndefined();

    expect(calls).toEqual(['renew', 'clearTokens']);
  });
});
