import { logout as logoutApi } from './auth';
import { unregisterPushDevice } from './push-registration';
import { getValidAccessToken } from './session';
import { clearTokens, getRefreshToken } from './token-storage';

/**
 * Ends this device's session, in the only order that works:
 *
 * 1. **Retire this device's push row**, while the session can still authorise the call. It used
 *    to run from an effect after the tokens were cleared, so it went out with no token, was
 *    refused, and the previous account's notifications kept arriving on the handset (backend
 *    review 2026-12-16, §1 #7).
 * 2. **End the session on the server.** The refresh token is read after any renewal the calls
 *    above needed, so the one named is the current one and not a token a renewal just replaced.
 * 3. **Forget the tokens.**
 *
 * The first two are best effort: signing out must always work offline or with a dead session,
 * and the server retires another account's row for this device when the next person signs in.
 */
export async function endSession(userId: number | null | undefined): Promise<void> {
  try {
    await getValidAccessToken();
    if (userId != null) await unregisterPushDevice(userId);
    await logoutApi(await getRefreshToken());
  } catch {
    /* ignore: proceed with the local sign-out */
  }
  await clearTokens();
}
