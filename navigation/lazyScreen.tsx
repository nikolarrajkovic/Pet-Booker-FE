import React, { Suspense, type ComponentType } from 'react';
import { Platform, View } from 'react-native';
import PetLoader from '../components/shared/PetLoader';

/**
 * A screen whose code is fetched the first time it is opened. On the web every screen used to be
 * in the one entry file, read before the first screen drew: an admin's, a partner's and the
 * Community area's screens with it, which most visitors never open (review 2026-12-16, T21).
 * `load` must be an `import()` written at the call site, which is where the bundler cuts the
 * file. On a phone the code is already in the app and arrives at once.
 */
export function lazyScreen<P extends object>(
  load: () => Promise<{ default: ComponentType<P> }>
): ComponentType<P> {
  const Lazy = React.lazy(() => load().catch(reloadOnceForNewFiles));
  function LazyScreen(props: P) {
    return (
      <Suspense
        fallback={
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <PetLoader />
          </View>
        }>
        <Lazy {...props} />
      </Suspense>
    );
  }
  return LazyScreen;
}

const RELOADED_AT = 'petbooker:lazy-reload-at';

/**
 * A deploy replaces the files, so a page opened before it asks for a screen's file that is gone.
 * The page is reloaded once to pick up the new ones; a second failure within a minute (offline,
 * say) is thrown, rather than reloading in a loop.
 */
function reloadOnceForNewFiles(error: unknown): Promise<never> {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      const last = Number(window.sessionStorage.getItem(RELOADED_AT) ?? 0);
      if (Date.now() - last > 60_000) {
        window.sessionStorage.setItem(RELOADED_AT, String(Date.now()));
        window.location.reload();
        return new Promise<never>(() => {});
      }
    } catch {
      // No session storage: fall through and report the failure.
    }
  }
  return Promise.reject(error);
}
