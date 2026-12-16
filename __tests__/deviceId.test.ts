/**
 * This install's push-device id (services/device-id.ts). It has to be the same on every launch:
 * the id used before was new each time, so every cold start added a device row and sign-out
 * could not find the one to retire (backend review 2026-12-16, §1 #7).
 */
import * as SecureStore from 'expo-secure-store';
import { forgetDeviceIdForTests, getDeviceId } from '../services/device-id';

let mockNextId = 0;
jest.mock('expo-crypto', () => ({ randomUUID: jest.fn(() => `generated-${++mockNextId}`) }));

const getItem = SecureStore.getItemAsync as jest.Mock;
const setItem = SecureStore.setItemAsync as jest.Mock;

describe('getDeviceId', () => {
  let stored: Record<string, string>;

  beforeEach(() => {
    stored = {};
    mockNextId = 0;
    forgetDeviceIdForTests();
    getItem.mockReset().mockImplementation(async (key: string) => stored[key] ?? null);
    setItem.mockReset().mockImplementation(async (key: string, value: string) => {
      stored[key] = value;
    });
  });

  it('is the same id on a second call', async () => {
    const first = await getDeviceId();
    const second = await getDeviceId();

    expect(first).toBe('generated-1');
    expect(second).toBe(first);
    expect(setItem).toHaveBeenCalledTimes(1);
  });

  it('is the same id on the next launch', async () => {
    const first = await getDeviceId();

    forgetDeviceIdForTests(); // a new launch: nothing in memory, only what the device kept
    const afterRestart = await getDeviceId();

    expect(afterRestart).toBe(first);
    expect(setItem).toHaveBeenCalledTimes(1);
  });

  it('generates one id when two callers ask at once', async () => {
    const [a, b] = await Promise.all([getDeviceId(), getDeviceId()]);

    expect(a).toBe(b);
    expect(setItem).toHaveBeenCalledTimes(1);
  });

  it('never writes over a stored id it could not read', async () => {
    stored.push_device_id = 'kept';
    getItem.mockRejectedValueOnce(new Error('keychain locked'));

    const thisRun = await getDeviceId();
    expect(thisRun).toBe('generated-1');
    expect(setItem).not.toHaveBeenCalled();

    forgetDeviceIdForTests();
    expect(await getDeviceId()).toBe('kept');
  });
});
