import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  ReactNode,
} from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import { useTheme } from './ThemeContext';
import { useTopInset } from '../hooks/useSafeAreaSpacing';
import { useResponsive } from '../hooks/useResponsive';
import { TOPBAR_HEIGHT } from '../components/layout/topBarMetrics';
import ToastView, { ToastItem, ToastVariant } from '../components/shared/Toast';

export type ToastOptions = {
  /**
   * Makes the toast a way in, not just an announcement: tapping it dismisses the toast and runs
   * this. Used for the arrival of something that lives on a screen — a message goes to its
   * thread — so the user is not left to go and find it.
   */
  onPress?: () => void;
};

type ToastContextType = {
  /** Generic — show a toast of any variant (defaults to 'error'). */
  showToast: (message: string, variant?: ToastVariant, options?: ToastOptions) => void;
  /** Show a red error toast — the primary API-failure entry point. */
  showError: (message: string, options?: ToastOptions) => void;
  /** Show a green success toast. */
  showSuccess: (message: string, options?: ToastOptions) => void;
  /** Show a blue info toast. */
  showInfo: (message: string, options?: ToastOptions) => void;
};

const ToastContext = createContext<ToastContextType | undefined>(undefined);

const AUTO_DISMISS_MS = 4500;
/**
 * An error stays twice as long: it is the one a user has to act on, and 4.5 seconds is not enough
 * to read two lines with a screen reader or to look up from the keyboard (review 2026-12-16, T22).
 */
const ERROR_DISMISS_MS = 10000;
const MAX_TOASTS = 3;

/**
 * App-wide toast host. Renders its children plus a top overlay that surfaces
 * transient messages (primarily API errors). Mounted high in the tree (under
 * ThemeProvider) so every screen can call `useToast().showError(...)`.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const { isDarkMode } = useTheme();
  const topInset = useTopInset();
  const { isWebLayout } = useResponsive();
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const idRef = useRef(0);
  const timers = useRef<Record<number, ReturnType<typeof setTimeout>>>({});

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
    const timer = timers.current[id];
    if (timer) {
      clearTimeout(timer);
      delete timers.current[id];
    }
  }, []);

  const showToast = useCallback(
    (message: string, variant: ToastVariant = 'error', options?: ToastOptions) => {
      const msg = (message ?? '').toString().trim();
      if (!msg) return;
      const id = ++idRef.current;
      setToasts((prev) => {
        // Drop any existing toast with the same text so we don't stack duplicates,
        // then cap the visible count.
        const next = [
          ...prev.filter((t) => t.message !== msg),
          { id, message: msg, variant, onPress: options?.onPress },
        ];
        return next.slice(-MAX_TOASTS);
      });
      timers.current[id] = setTimeout(
        () => dismiss(id),
        variant === 'error' ? ERROR_DISMISS_MS : AUTO_DISMISS_MS
      );
      // iOS has no live regions, so the toast is read out on purpose; on Android and the web the
      // host below is a live region and announces it itself.
      if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(msg);
    },
    [dismiss]
  );

  const showError = useCallback(
    (m: string, o?: ToastOptions) => showToast(m, 'error', o),
    [showToast]
  );
  const showSuccess = useCallback(
    (m: string, o?: ToastOptions) => showToast(m, 'success', o),
    [showToast]
  );
  const showInfo = useCallback(
    (m: string, o?: ToastOptions) => showToast(m, 'info', o),
    [showToast]
  );

  // One value object per change, not per render: a new object re-renders every reader of the
  // context, and a toast showing and going re-rendered most of the app twice (review 2026-12-16,
  // T21).
  const value = useMemo(
    () => ({ showToast, showError, showSuccess, showInfo }),
    [showToast, showError, showSuccess, showInfo]
  );

  // Clear any pending timers if the provider unmounts.
  useEffect(() => {
    const pending = timers.current;
    return () => {
      Object.values(pending).forEach(clearTimeout);
    };
  }, []);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        {/*
          Toasts hang outside the navigator, so they get no safe-area treatment from it — hence
          the real inset here rather than `StatusBar.currentHeight`, which is Android-only and
          unreliable under edge-to-edge. There is no SafeAreaView around this any more: React
          Native's insets on iOS only, so on Android the first toast landed under the status bar.
        */}
        {/* On the web design a toast is a card at the top right, under the top bar. Stretched
            across the window like the phone's, it was a 1400px strip laid over the top bar —
            hiding search and the account menu for as long as it showed. */}
        <View
          pointerEvents="box-none"
          // A live region: a screen reader reads out a toast as it appears. It has to exist
          // before the toast does, which is why it is the host and not each toast.
          aria-live="polite"
          style={
            isWebLayout
              ? {
                  position: 'absolute',
                  top: TOPBAR_HEIGHT + 12,
                  right: 24,
                  width: 400,
                  maxWidth: '90%',
                }
              : { paddingTop: topInset + 8, paddingHorizontal: 16 }
          }>
          {toasts.map((t) => (
            <ToastView key={t.id} toast={t} isDarkMode={isDarkMode} onDismiss={dismiss} />
          ))}
        </View>
      </View>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}
