/**
 * Registering this device for push (services/push-registration.ts) names it by the id the
 * device keeps, so a second launch finds its row instead of adding one.
 */
import { registerPushDevice, unregisterPushDevice } from '../services/push-registration';

const mockApiList = jest.fn();
const mockApiJson = jest.fn();
const mockApiVoid = jest.fn();

jest.mock('../services/http', () => ({
  apiList: (...args: unknown[]) => mockApiList(...args),
  apiJson: (...args: unknown[]) => mockApiJson(...args),
  apiVoid: (...args: unknown[]) => mockApiVoid(...args),
}));
jest.mock('../services/device-id', () => ({ getDeviceId: jest.fn(async () => 'install-1') }));
jest.mock('expo-constants', () => ({
  __esModule: true,
  // A new sessionId per launch is what the device id used to fall back to.
  default: {
    sessionId: 'changes-every-launch',
    expoConfig: { extra: { eas: { projectId: 'p' } } },
  },
}));
jest.mock('expo-notifications', () => ({
  getExpoPushTokenAsync: jest.fn(async () => ({ data: 'ExponentPushToken[test]' })),
  getPermissionsAsync: jest.fn(async () => ({
    status: 'granted',
    granted: true,
    canAskAgain: true,
  })),
  requestPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true })),
  setNotificationChannelAsync: jest.fn(async () => undefined),
  AndroidImportance: { DEFAULT: 3 },
  AndroidNotificationVisibility: { PRIVATE: 0 },
}));

describe('push registration', () => {
  beforeEach(() => {
    mockApiList.mockReset();
    mockApiJson.mockReset().mockResolvedValue({});
    mockApiVoid.mockReset().mockResolvedValue(undefined);
  });

  it('creates one row under the install id, and finds it on the next launch', async () => {
    mockApiList.mockResolvedValueOnce([]);
    expect(await registerPushDevice(7)).toBe(true);
    const created = mockApiJson.mock.calls[0][1].body;
    expect(created.deviceId).toBe('install-1');

    // Next launch: the row is there under the same id, so nothing is written.
    mockApiJson.mockClear();
    mockApiList.mockResolvedValueOnce([{ ...created, id: 31 }]);
    expect(await registerPushDevice(7)).toBe(true);
    expect(mockApiJson).not.toHaveBeenCalled();
  });

  it('retires the row of this install on sign-out', async () => {
    mockApiList.mockResolvedValueOnce([
      {
        id: 30,
        userId: 7,
        platform: 0,
        deviceId: 'another-phone',
        pushToken: 't0',
        isEnabled: true,
      },
      { id: 31, userId: 7, platform: 0, deviceId: 'install-1', pushToken: 't1', isEnabled: true },
    ]);

    await unregisterPushDevice(7);

    expect(mockApiVoid).toHaveBeenCalledTimes(1);
    expect(mockApiVoid.mock.calls[0][0]).toBe('/api/user-push-devices/31');
    expect(mockApiVoid.mock.calls[0][1].body.isEnabled).toBe(false);
  });
});
