import { useEffect, useRef } from 'react';
import * as Notifications from 'expo-notifications';
import { useAuth } from '../context/AuthContext';
import {
  configureForegroundNotifications,
  registerPushDevice,
} from '../services/push-registration';
import { followNotificationRoute, routeForPayload } from '../navigation/notificationRoute';
import { markNotificationRead, pushNotificationPayload } from '../services/app-notifications';
import { useNotifications } from '../context/NotificationsContext';

/**
 * Device push, end to end: registers this device while signed in and routes a tapped
 * notification to the screen it is about. Sign-out retires the device itself
 * (`services/end-session.ts`), while it still has a session to do it with.
 *
 * Mounted once from App, next to the navigation container — routing a tap needs the navigator,
 * and a cold start from a notification arrives before any screen exists, so the ref has to be
 * the app-level one rather than a screen's own hook.
 */
export function usePushNotifications(navReady: boolean): void {
  const { currentUser } = useAuth();
  const { refreshUnreadCount } = useNotifications();
  // A ProviderProfile session has no Domain.User, so it has no devices to register — the
  // backend only pushes to users. Keyed off the same id the registration writes.
  const userId = currentUser?.id ?? null;
  const registeredForRef = useRef<number | null>(null);
  const coldStartTapReadRef = useRef(false);

  useEffect(() => {
    configureForegroundNotifications();
  }, []);

  // Register on sign-in. Runs on every launch while signed in, which is deliberate: Expo
  // reissues tokens, and an upsert on deviceId makes a repeat call cheap.
  useEffect(() => {
    if (userId == null) return;
    if (registeredForRef.current === userId) return;
    registeredForRef.current = userId;
    registerPushDevice(userId);
  }, [userId]);

  // Signed out: forget who was registered, so the next sign-in registers again. The device's
  // row was retired by sign-out itself; doing it from here ran after the tokens were gone, so
  // the call went out unauthenticated and the previous account's pushes kept arriving.
  useEffect(() => {
    if (userId == null) registeredForRef.current = null;
  }, [userId]);

  // A tap is the only interaction worth routing. Foreground arrivals are left alone: the badge
  // and the live SignalR push already update the UI, and yanking someone out of what they are
  // doing because a message landed would be hostile.
  useEffect(() => {
    if (!navReady) return;

    // Where a tap leads is defined once, in navigation/notificationRoute, and shared with the
    // in-app toast — so the same notification lands in the same place whether the app was open.
    const handleTap = (data: Record<string, unknown> | undefined) => {
      if (!data) return;
      const payload = pushNotificationPayload(data);
      // Acting on a notification is reading it. Without this the row stays unread, so a user who
      // deals with everything from the lock screen comes back to a badge with nothing new behind
      // it. Best-effort — the count is re-seeded from the API either way.
      if (payload.notificationId) {
        markNotificationRead(payload.notificationId)
          .catch(() => {})
          .finally(refreshUnreadCount);
      }
      followNotificationRoute(routeForPayload(payload));
    };

    // A notification that launched the app from cold is not delivered as an event — it is
    // waiting in the "last response" slot, and is missed entirely without this read. Read once
    // per launch: the slot keeps its tap for as long as the app runs, and this effect runs again
    // whenever the session changes, so every sign-in and sign-out used to follow the same old
    // tap again, sometimes into the previous account's booking.
    let cancelled = false;
    if (!coldStartTapReadRef.current) {
      coldStartTapReadRef.current = true;
      Notifications.getLastNotificationResponseAsync()
        .then((response) => {
          if (cancelled || !response) return;
          handleTap(response.notification.request.content.data as Record<string, unknown>);
        })
        .catch(() => {});
    }

    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      handleTap(response.notification.request.content.data as Record<string, unknown>);
    });

    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, [navReady, refreshUnreadCount]);
}
