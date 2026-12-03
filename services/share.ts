import { Platform, Share } from 'react-native';

/**
 * Sharing a link to a page of the web app (an adoption listing first).
 *
 * The link must point at the web app, so a phone needs its public origin: `EXPO_PUBLIC_WEB_BASE_URL`,
 * inlined at build time like the support contact (read with direct member access, the only form Expo
 * inlines). Without it a phone build cannot know the address, so `canShare()` is false there and the
 * Share action hides itself, the repo's rule for a surface without its configuration. The web build
 * uses the origin it is served from.
 *
 * `Platform.OS` is a capability check here (which share API exists), not a layout decision.
 */
const configuredBaseUrl = (): string | null =>
  process.env.EXPO_PUBLIC_WEB_BASE_URL?.trim().replace(/\/+$/, '') || null;

function baseUrl(): string | null {
  if (Platform.OS === 'web') {
    return typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : configuredBaseUrl();
  }
  return configuredBaseUrl();
}

/** Whether this build can share a link: always on the web, on a phone only with the origin set. */
export function canShare(): boolean {
  return baseUrl() !== null;
}

/** The full address of an app path ("community/adoption/12"), or null when the origin is unknown. */
export function shareUrl(path: string): string | null {
  const base = baseUrl();
  return base ? `${base}/${path.replace(/^\/+/, '')}` : null;
}

export type ShareOutcome = 'shared' | 'copied' | 'dismissed';

/**
 * Offers the link through the system share sheet. On the web without `navigator.share` the link is
 * copied instead (`'copied'`: the caller says so, e.g. "Link copied"). A sheet the user closes
 * resolves `'dismissed'`; any other failure rejects, for the caller's error toast.
 */
export async function shareLink(title: string, path: string): Promise<ShareOutcome> {
  const url = shareUrl(path);
  if (!url) throw new Error('Sharing is not available in this build.');

  if (Platform.OS === 'web') {
    const nav = typeof navigator !== 'undefined' ? navigator : undefined;
    if (nav && typeof nav.share === 'function') {
      try {
        await nav.share({ title, url });
        return 'shared';
      } catch (error) {
        if ((error as { name?: string })?.name === 'AbortError') return 'dismissed';
        throw error;
      }
    }
    if (nav?.clipboard?.writeText) {
      await nav.clipboard.writeText(url);
      return 'copied';
    }
    throw new Error('Sharing is not available in this browser.');
  }

  // iOS shows `url` as the shared item; Android shares only `message`, so the link goes in it.
  const result = await Share.share(
    Platform.OS === 'ios' ? { message: title, url } : { message: `${title}\n${url}` }
  );
  return result.action === Share.dismissedAction ? 'dismissed' : 'shared';
}
