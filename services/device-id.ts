import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';

/**
 * This install's id, for its push-device row (`UserPushDevice.deviceId`): generated once, kept in
 * SecureStore, and the same on every launch.
 *
 * It used to be `Constants.installationId`, which Expo removed, falling back to
 * `Constants.sessionId`, which is new on every launch. So every cold start added a device row,
 * each with the same push token, and sign-out could never find "this device's" row to retire
 * (backend review 2026-12-16, §1 #7).
 *
 * Native only: the web build never registers a device (`push-registration.web.ts`).
 */
const KEY = 'push_device_id';

let pending: Promise<string> | null = null;

/** The stored id, or a new one stored now. Concurrent callers share one read (and one new id). */
export function getDeviceId(): Promise<string> {
  pending ??= load();
  return pending;
}

async function load(): Promise<string> {
  try {
    const stored = await SecureStore.getItemAsync(KEY);
    if (stored) return stored;
  } catch {
    // The store can't be read right now (a locked keychain). Don't write over what may be
    // there: use an id for this run only, and the stored one is found again next launch.
    return Crypto.randomUUID();
  }

  const id = Crypto.randomUUID();
  try {
    await SecureStore.setItemAsync(KEY, id);
  } catch {
    // Not saved: this run keeps the id, the next launch makes another. Push still works.
  }
  return id;
}

/** Forgets the in-memory copy, as a new launch does. Tests only. */
export function forgetDeviceIdForTests(): void {
  pending = null;
}
