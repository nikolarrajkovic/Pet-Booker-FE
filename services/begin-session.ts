import { clearCache } from './cache';
import { saveTokens } from './token-storage';

/**
 * Starts this device's session. The shared cache is emptied first: what it holds was read as a
 * guest (or as whoever was here before), and per-caller fields such as `isMine` and `myRequest`
 * kept their guest values for up to 30 seconds after signing in (backend review 2026-12-16, T16).
 */
export async function beginSession(accessToken: string, refreshToken?: string): Promise<void> {
  clearCache();
  await saveTokens(accessToken, refreshToken);
}
