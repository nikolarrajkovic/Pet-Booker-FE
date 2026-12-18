import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { useNavigation, usePreventRemove } from '@react-navigation/native';
import { useLocale } from '../context/LocaleContext';
import { showAlert } from '../services/alert';

/** The browser's current address, or null off the web. */
function webPath(): string | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.location) return null;
  return window.location.pathname + window.location.search;
}

/**
 * Whether a form differs from its last clean state (review 2026-12-16, T23).
 *
 * `values` is what the form would save; it is compared as JSON with the values it had when it
 * was last clean. The first render is clean. A form that fills itself after mounting (a load, a
 * default) or that saves and stays on screen calls `markClean()` in the same update: the values
 * of the next render become the clean state. Comparing against the stored record instead would
 * call a saved form unsaved whenever the server normalised a value (a phone number, trimmed text).
 */
export function useFormBaseline(values: unknown) {
  const current = JSON.stringify(values);
  const [baseline, setBaseline] = useState(current);
  const [cleanAt, setCleanAt] = useState(0);
  const [capturedAt, setCapturedAt] = useState(0);
  if (capturedAt !== cleanAt) {
    // Adjusting state while rendering, React's pattern for state derived from a change.
    setCapturedAt(cleanAt);
    setBaseline(current);
  }
  const markClean = useCallback(() => setCleanAt((n) => n + 1), []);
  const clean = capturedAt !== cleanAt ? current : baseline;
  return { dirty: current !== clean, markClean };
}

type GuardOptions = {
  /**
   * A form of several steps: Back (the hardware button, the gesture) goes to the step before
   * instead of leaving. Null on the first step.
   */
  previousStep?: (() => void) | null;
};

/**
 * Asks before a form with unsaved changes is left: Back, the gesture, a sidebar or tab link, and
 * on the web a reload or a closed tab. Nothing was asked anywhere until T23, so a slip of Back
 * lost a service, a listing or a whole partner application.
 *
 * Call `release()` before navigating away on purpose (after a save), so that navigation passes.
 */
export function useUnsavedChangesGuard(dirty: boolean, { previousStep = null }: GuardOptions = {}) {
  const navigation = useNavigation();
  const { t } = useLocale();
  const released = useRef(false);
  // The address this screen was showing at its last render (web only).
  const shownPath = useRef<string | null>(null);
  useEffect(() => {
    shownPath.current = webPath();
  });

  usePreventRemove(dirty || previousStep != null, ({ data }) => {
    if (released.current) {
      navigation.dispatch(data.action);
      return;
    }
    if (previousStep && (data.action.type === 'GO_BACK' || data.action.type === 'POP')) {
      previousStep();
      return;
    }
    if (!dirty) {
      navigation.dispatch(data.action);
      return;
    }
    // The browser's Back moves the address before the navigator hears of it, and React Navigation
    // doesn't move it back when the removal is stopped: the form stayed under the previous page's
    // address, with Back spent. Keeping the form steps forward again.
    const browserMoved = shownPath.current != null && webPath() !== shownPath.current;
    showAlert(t('common.unsavedTitle'), t('common.unsavedMessage'), [
      {
        text: t('common.keepEditing'),
        style: 'cancel',
        onPress: browserMoved ? () => window.history.forward() : undefined,
      },
      {
        text: t('common.discard'),
        style: 'destructive',
        onPress: () => navigation.dispatch(data.action),
      },
    ]);
  });

  // A reload or a closed tab never reaches the navigator: the browser asks with its own words.
  useEffect(() => {
    if (Platform.OS !== 'web' || !dirty) return;
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (released.current) return;
      event.preventDefault();
      // Older browsers ask only when a value is returned.
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  const release = useCallback(() => {
    released.current = true;
  }, []);
  return { release };
}
