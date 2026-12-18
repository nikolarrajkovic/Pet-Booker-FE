import React, { useCallback, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity } from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { linkTo } from '../../../navigation/links';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useTabBarSpacing } from '../../../hooks/useSafeAreaSpacing';
import { BRAND_GREEN, ON_BRAND_GREEN, useThemeColors } from '../../../hooks/useThemeColors';
import { useAuth } from '../../../context/AuthContext';
import { useToast } from '../../../context/ToastContext';
import { useLocale } from '../../../context/LocaleContext';
import { useMessages } from '../../../context/MessagesContext';
import { getErrorMessage } from '../../../services/http';
import {
  countBookings,
  BookingState,
  BookingStatusType,
  formatBookingDate,
} from '../../../services/bookings';
import { formatMoney } from '../../../services/currency';
import {
  getProviderOverviewStats,
  getProviderEarnings,
  getProviderRecentActivity,
  monthOverMonthChangePct,
  ActivityEntry,
} from '../../../services/stats';
import { getServices } from '../../../services/services';
import { ModerationStatus, getServiceProvider } from '../../../services/service-providers';
import { formatModerationTime } from '../../admin-partners-screen/components/moderationFormat';
import ScreenLayout from '../../../components/shared/ScreenLayout';
import { useResponsive } from '../../../hooks/useResponsive';
import { usePageGutter } from '../../../hooks/usePageGutter';
import { formatDayMonth } from '../../../i18n/dates';

// ─── Formatting / time helpers ───────────────────────────────────────────────
const fmtPct = (p: number | null): string | undefined =>
  p == null ? undefined : `${p >= 0 ? '+' : ''}${Math.round(p)}%`;

// Translate function shape shared by the helpers below.
type TFn = (key: any, params?: Record<string, string | number>) => string;

function relativeTime(t: TFn, iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const mins = Math.floor((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return t('notifications.justNow');
  if (mins < 60) return t('notifications.minutesAgo', { m: mins });
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return t('notifications.hoursAgo', { h: hrs });
  const days = Math.floor(hrs / 24);
  if (days === 1) return t('partnerHub.yesterday');
  if (days < 7) return t('notifications.daysAgo', { d: days });
  return formatDayMonth(d);
}

// ─── Computed dashboard shape ────────────────────────────────────────────────
type ActivityItem = {
  id: number;
  title: string;
  time: string;
  icon: any;
  iconBg: string;
  iconColor: string;
  bookingId?: number;
};

type HubData = {
  revenueThisMonth: number;
  revenueChangePct: number | null;
  /** Currency the money figures are in (server-reported, provider's own). */
  currency: string | null;
  totalClients: number;
  appointments: number;
  rating: number | null;
  todayCount: number;
  newRequests: number;
  activePromos: number;
  /** All of the partner's services, and how many a customer can book (null until loaded). */
  serviceCount: number | null;
  bookableServices: number | null;
  hasLiveSession: boolean;
  recent: ActivityItem[];
};

const EMPTY_HUB: HubData = {
  revenueThisMonth: 0,
  revenueChangePct: null,
  currency: null,
  totalClients: 0,
  appointments: 0,
  rating: null,
  todayCount: 0,
  newRequests: 0,
  activePromos: 0,
  serviceCount: null,
  bookableServices: null,
  hasLiveSession: false,
  recent: [],
};

/**
 * Maps a server activity entry to a display row. The entry's `description` is
 * backend English free text, so the title is rebuilt from `status` (which has a
 * localized equivalent) and the counterparty name instead.
 */
function toActivity(t: TFn, e: ActivityEntry, index: number): ActivityItem {
  const client = e.otherPartyName?.trim() || t('partnerHub.aClient');
  const time = relativeTime(t, e.occurredAt);
  // `bookingId` repeats across entries (one booking emits several events), so it
  // can't be the list key on its own.
  const id = index;

  switch (e.status) {
    case BookingStatusType.ServiceRequestedByUser:
      return {
        id,
        bookingId: e.bookingId,
        title: t('partnerHub.newBookingRequestFrom', { name: client }),
        time,
        icon: 'calendar-outline',
        iconBg: '#E8F5EF',
        iconColor: BRAND_GREEN,
      };
    case BookingStatusType.ServiceConfirmedByProvider:
      return {
        id,
        bookingId: e.bookingId,
        title: t('partnerHub.bookingConfirmedFor', { name: client }),
        time,
        icon: 'checkmark-circle-outline',
        iconBg: '#E8F5EF',
        iconColor: BRAND_GREEN,
      };
    case BookingStatusType.ServiceStarted:
      return {
        id,
        bookingId: e.bookingId,
        title: t('partnerHub.serviceStartedFor', { name: client }),
        time,
        icon: 'play-circle-outline',
        iconBg: '#FEE2E2',
        iconColor: '#EF4444',
      };
    case BookingStatusType.ServiceEnded:
      return {
        id,
        bookingId: e.bookingId,
        title: t('partnerHub.serviceCompletedFor', { name: client }),
        time,
        icon: 'checkmark-done-outline',
        iconBg: '#EEF2FF',
        iconColor: '#6366F1',
      };
    case BookingStatusType.DeclinedByProvider:
    case BookingStatusType.CancelledByUser:
      return {
        id,
        bookingId: e.bookingId,
        title: t('partnerHub.bookingCancelledFor', { name: client }),
        time,
        icon: 'close-circle-outline',
        iconBg: '#FEE2E2',
        iconColor: '#EF4444',
      };
    default:
      return {
        id,
        bookingId: e.bookingId,
        title: t('partnerHub.bookingFrom', { name: client }),
        time,
        icon: 'calendar-outline',
        iconBg: '#E8F5EF',
        iconColor: BRAND_GREEN,
      };
  }
}

/**
 * Counts a partner's enabled discounts across all their services, and whether any service can be
 * booked — the setup card's question.
 *
 * One request, not 1 + N: the service list already embeds each service's `discounts[]`, so the
 * per-service fetch this used to fan out was asking the server to repeat what it had just sent.
 * The list ranks bookable services first, so "none bookable on the first page" means none at all.
 */
async function loadServiceSummary(
  providerId: number
): Promise<{ activePromos: number; serviceCount: number | null; bookableServices: number | null }> {
  try {
    const services = await getServices({ serviceProviderId: providerId });
    return {
      activePromos: services.flatMap((s) => s.discounts ?? []).filter((d) => d.isEnabled).length,
      serviceCount: services.length,
      bookableServices: services.filter((s) => s.isActive !== false && s.isBookable !== false)
        .length,
    };
  } catch {
    return { activePromos: 0, serviceCount: null, bookableServices: null };
  }
}

/**
 * Counts the requests actually waiting on the partner — the ones NewRequests will show.
 *
 * NOT `overview.pendingRequests`: that figure is an activity roll-up, not the live queue, and
 * it disagrees with the queue (verified live 2026-08-10 — it reported 2 for a provider whose
 * bookings included zero in `ServiceRequestedByUser`). The badge is a promise about what the
 * next screen contains, so it has to be counted the same way NewRequests counts it. This is the
 * same correction AdminDashboard already applies to `/admin/banner` — see `services/stats.ts`.
 */
async function countPendingRequests(providerId: number): Promise<number> {
  try {
    // Exactly the New tab's query: awaiting a decision and not expired.
    return await countBookings({ serviceProviderId: providerId, state: BookingState.Upcoming });
  } catch {
    return 0;
  }
}

/**
 * Counts the partner's appointments for TODAY.
 *
 * The overview stats have no "today" bucket, so this stays a booking query — but
 * a day-scoped one (the BookingFrom/BookingTo range filter is server-side), not
 * the old "fetch 200 bookings and filter in JS" roll-up.
 */
async function countToday(providerId: number): Promise<number> {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfTomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  try {
    return await countBookings({
      serviceProviderId: providerId,
      // Booking times are naive wall-clock — serialize the bounds the same way.
      bookingFrom: formatBookingDate(startOfToday),
      bookingTo: formatBookingDate(startOfTomorrow),
      // Neither cancelled nor expired: appointments that are actually on today.
      states: [
        BookingState.Upcoming,
        BookingState.Accepted,
        BookingState.InProgress,
        BookingState.Completed,
      ],
    });
  } catch {
    return 0;
  }
}

// ─── Quick Actions (static config; titles/subtitles are translation keys,
// resolved with t() at render; badges are computed) ─────────────────────────
const QUICK_ACTIONS = [
  {
    id: 'live-session',
    titleKey: 'partnerHub.liveSession',
    subtitleKey: 'partnerHub.liveSessionSub',
    icon: 'radio-outline' as const,
    iconBg: '#FEE2E2',
    iconColor: '#EF4444',
    route: 'LiveSession',
  },
  {
    id: 'schedule',
    titleKey: 'partnerHub.mySchedule',
    subtitleKey: 'partnerHub.myScheduleSub',
    icon: 'calendar-outline' as const,
    iconBg: '#EEF2FF',
    iconColor: '#6366F1',
    route: 'MySchedule',
  },
  {
    id: 'requests',
    titleKey: 'partnerHub.requests',
    subtitleKey: 'partnerHub.requestsSub',
    icon: 'notifications-outline' as const,
    iconBg: '#FEE2E2',
    iconColor: '#EF4444',
    route: 'NewRequests',
  },
  {
    // Requests sent to several providers at once; the first to accept gets the booking.
    id: 'group-requests',
    titleKey: 'groupRequest.navInbox',
    subtitleKey: 'groupRequest.hubSub',
    icon: 'people-outline' as const,
    iconBg: '#E0F2FE',
    iconColor: '#0284C7',
    route: 'GroupRequests',
  },
  {
    // A customer can now ask a question before booking anything, so the provider needs a way
    // in that doesn't go through a booking — this is where those enquiries land.
    id: 'messages',
    titleKey: 'partnerHub.messages',
    subtitleKey: 'partnerHub.messagesSub',
    icon: 'chatbubble-ellipses-outline' as const,
    iconBg: '#DCFCE7',
    iconColor: '#16A34A',
    route: 'Messages',
  },
  {
    id: 'services',
    titleKey: 'partnerHub.myServices',
    subtitleKey: 'partnerHub.myServicesSub',
    icon: 'bar-chart-outline' as const,
    iconBg: '#F3E8FF',
    iconColor: '#A855F7',
    route: 'MyServices',
  },
  {
    id: 'promotions',
    titleKey: 'partnerHub.promotions',
    subtitleKey: 'partnerHub.promotionsSub',
    icon: 'flash-outline' as const,
    iconBg: '#FEF3C7',
    iconColor: '#F59E0B',
    route: 'Promotions',
  },
  {
    // Name, About, contact and address — asked once by the application, editable here.
    id: 'business-profile',
    titleKey: 'businessProfile.title',
    subtitleKey: 'businessProfile.hubSub',
    icon: 'storefront-outline' as const,
    iconBg: '#E0F2FE',
    iconColor: '#0369A1',
    route: 'BusinessProfile',
  },
  {
    // Days the whole business is closed (decided 2026-11-18).
    id: 'time-off',
    titleKey: 'timeOff.title',
    subtitleKey: 'timeOff.hubSub',
    icon: 'moon-outline' as const,
    iconBg: '#EDE9FE',
    iconColor: '#7C3AED',
    route: 'TimeOff',
  },
];

/**
 * The stat pills: a sideways scroller on a phone, a wrapping row on the web design.
 *
 * A horizontal scrollbar is the one gesture mouse users do not think to try, so on a wide page
 * the pills wrap into place instead of hiding four of five off the right edge.
 */
function PillRow({ isWebLayout, children }: { isWebLayout: boolean; children: React.ReactNode }) {
  const gutter = usePageGutter();
  if (isWebLayout) {
    return (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 20 }}>
        {children}
      </View>
    );
  }
  return (
    // `marginBottom: 32` is the sheet overlap, not a spacing choice: on the phone design
    // `ScreenLayout` pulls the content sheet up by `-mt-8` over the green slab, and `AppHeader`'s
    // own `pb-6` only covers 24 of those 32px. The last thing in `headerChildren` has to clear the
    // remainder itself or the sheet cuts across it — which is what was slicing the bottom off
    // these pills. Same reason `ProfileScreen`'s header card carries `mb-8`.
    // Bleeds to the window edges (cancelling the header's gutter, then padding the content by
    // it), so the row scrolls out from under the edge instead of stopping at an invisible line
    // one gutter in — the same treatment as the Home category pills.
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ marginTop: 16, marginBottom: 32, marginHorizontal: -gutter.value }}
      contentContainerStyle={{ gap: 10, paddingHorizontal: gutter.value }}>
      {children}
    </ScrollView>
  );
}

export default function PartnerHubScreen() {
  const gutter = usePageGutter();
  const navigation = useNavigation();
  const { isDarkMode, hex } = useThemeColors();
  const { currentUser } = useAuth();
  const { showError } = useToast();
  const { t } = useLocale();
  const { isWebLayout } = useResponsive();
  const { unreadCount: unreadMessages, refreshUnreadCount: refreshUnreadMessages } = useMessages();
  // The real inset on both platforms. React Native's SafeAreaView pads on iOS only, so this used
  // to be an Android-only branch bolted on beside it — two ways of doing one thing, and only ever
  // right on the platform whose turn it was.
  const tabBarSpacing = useTabBarSpacing();

  const cardBg = hex.card;
  const borderColor = hex.border;
  const activityBorder = isDarkMode ? '#2d3748' : '#F3F4F6';

  const [hub, setHub] = useState<HubData>(EMPTY_HUB);
  const [loaded, setLoaded] = useState(false);

  // Re-seed the messages badge on focus, like the counts below — a thread read on another
  // device shouldn't leave a stale number on the tile.
  useFocusEffect(
    useCallback(() => {
      refreshUnreadMessages();
    }, [refreshUnreadMessages])
  );

  // A timeout an admin set: the partner keeps working, but should know customers can't find them,
  // until when, and why. Read on focus, so a lift shows as soon as they come back to the hub.
  const [paused, setPaused] = useState<{ until: string; reason: string | null } | null>(null);
  useFocusEffect(
    useCallback(() => {
      const providerId = currentUser?.serviceProviderId || null;
      if (!providerId) {
        setPaused(null);
        return;
      }
      let cancelled = false;
      getServiceProvider(providerId)
        .then((dto) => {
          if (cancelled) return;
          setPaused(
            dto.moderationStatus === ModerationStatus.TimedOut && dto.timedOutUntil
              ? { until: dto.timedOutUntil, reason: dto.moderationReason ?? null }
              : null
          );
        })
        .catch(() => undefined);
      return () => {
        cancelled = true;
      };
    }, [currentUser?.serviceProviderId])
  );

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        const providerId = currentUser?.serviceProviderId || null;
        if (!providerId) {
          if (!cancelled) {
            setHub(EMPTY_HUB);
            setLoaded(true);
          }
          return;
        }
        try {
          // The headline numbers come from the server-side stats aggregate
          // (GET /api/stats/provider/*), which counts over ALL of the partner's
          // bookings — the old client-side roll-up summed only the first page.
          let statsError: unknown = null;
          const [overview, earnings, activity, todayCount, pendingRequests, serviceSummary] =
            await Promise.all([
              getProviderOverviewStats(providerId).catch((e) => {
                statsError = e;
                return null;
              }),
              // Two buckets is all the month-over-month delta needs.
              getProviderEarnings(providerId, 2).catch(() => []),
              getProviderRecentActivity(providerId, 4).catch(() => [] as ActivityEntry[]),
              countToday(providerId),
              countPendingRequests(providerId),
              loadServiceSummary(providerId),
            ]);
          if (!cancelled) {
            setHub({
              revenueThisMonth: overview?.totalEarningsThisMonth ?? 0,
              revenueChangePct: monthOverMonthChangePct(earnings),
              currency: overview?.currency ?? null,
              totalClients: overview?.totalClients ?? 0,
              appointments: overview?.upcomingAppointments ?? 0,
              // 0 reviews reads as "no rating yet", not a 0-star average.
              rating: overview && overview.totalReviews > 0 ? overview.averageRating : null,
              todayCount,
              newRequests: pendingRequests,
              ...serviceSummary,
              hasLiveSession: (overview?.inProgressAppointments ?? 0) > 0,
              recent: activity.map((e, i) => toActivity(t, e, i)),
            });
            setLoaded(true);
            // The dashboard otherwise degrades silently to zeros — surface the
            // failure of its primary data source so it doesn't read as "no activity".
            if (statsError) {
              showError(getErrorMessage(statsError, t('partnerHub.dashboardLoadFailed')));
            }
          }
        } catch {
          if (!cancelled) {
            setHub(EMPTY_HUB);
            setLoaded(true);
          }
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [currentUser?.serviceProviderId, t, showError])
  );

  const hasLiveSession = hub.hasLiveSession;
  const dash = (s: string) => (loaded ? s : '—');

  const pills = [
    {
      id: 'revenue',
      icon: 'cash-outline' as const,
      value: dash(formatMoney(hub.revenueThisMonth, hub.currency)),
      label: t('partnerHub.thisMonth'),
      change: loaded ? fmtPct(hub.revenueChangePct) : undefined,
    },
    {
      id: 'clients',
      icon: 'people-outline' as const,
      value: dash(String(hub.totalClients)),
      label: t('partnerHub.totalClients'),
      change: undefined,
    },
    {
      id: 'appointments',
      icon: 'calendar-outline' as const,
      value: dash(String(hub.appointments)),
      label: t('partnerHub.appointments'),
      change: undefined,
    },
    {
      id: 'rating',
      icon: 'star-outline' as const,
      value: loaded
        ? hub.rating && hub.rating > 0
          ? hub.rating.toFixed(1)
          : t('partnerHub.ratingNew')
        : '—',
      label: t('partnerHub.rating'),
      change: undefined,
    },
  ];

  const badgeFor = (id: string): string | null => {
    if (id === 'live-session') return hasLiveSession ? t('partnerHub.live') : null;
    if (id === 'schedule')
      return hub.todayCount > 0 ? t('partnerHub.nToday', { n: hub.todayCount }) : null;
    if (id === 'requests')
      return hub.newRequests > 0 ? t('partnerHub.nNew', { n: hub.newRequests }) : null;
    if (id === 'messages')
      return unreadMessages > 0 ? t('partnerHub.nNew', { n: unreadMessages }) : null;
    if (id === 'promotions')
      return hub.activePromos > 0 ? t('partnerHub.nActive', { n: hub.activePromos }) : null;
    return null;
  };

  // The green slab and the rounded sheet that rides up over it are phone chrome: they give the
  // status bar a background and separate a screen that fills the display. On the web design the
  // sidebar already frames the page, so the header is just a title — and the stat pills stop being
  // translucent-on-green (there is no green behind them any more) and become ordinary cards.

  return (
    // This screen drew its own root, its own green slab, its own back link and its own width cap
    // on two separate children — all of which `ScreenLayout` already provides, each written as an
    // `isWebLayout ?` branch kept in step with the shared one by hand. They were not, which is why
    // this page scrolled inside its own column rather than against the window edge: the rule that
    // flattens a screen's ScrollView keys on ScreenLayout's scroller, so a screen outside it
    // never got the fix.
    //
    // No `footer` here: the TabBar is mounted on the tab navigator, below every tab screen, so
    // passing one would put a second bar on the page.
    //
    // The phone header is kept verbatim in `headerChildren` — AppHeader centres a bare title,
    // and this one is left-aligned with a subtitle and a gear beside it. Same split as
    // ProfileScreen: the web design takes the shared page header, the phone design keeps its own.
    <ScreenLayout
      headerVariant="large"
      // ScreenLayout decides whether a back affordance belongs here: this is a bottom-bar tab on
      // the phone design and a sidebar destination on the web one, so it is top-level in both and
      // the button is suppressed either way. The hand-rolled `isWebLayout` this replaces predates
      // that rule and now says the same thing twice.
      showBackButton
      headerTitle={isWebLayout ? t('partnerHub.title') : undefined}
      headerSubtitle={
        isWebLayout
          ? t('partnerHub.welcomeBack', {
              name: currentUser?.firstName?.trim() || t('partnerHub.partner'),
            })
          : undefined
      }
      webHeaderRight={
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t('profile.settings')}
          onPress={() => (navigation as any).navigate('Settings')}
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            backgroundColor: hex.card,
            borderWidth: 1,
            borderColor: hex.border,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Ionicons name="settings-outline" size={20} color={hex.subtext} />
        </TouchableOpacity>
      }
      headerChildren={
        <>
          {!isWebLayout && (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
              }}>
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    color: hex.onHeader,
                    fontSize: 26,
                    fontWeight: '700',
                    letterSpacing: -0.5,
                  }}>
                  {t('partnerHub.title')}
                </Text>
                <Text
                  style={{
                    color: hex.onHeader,
                    fontSize: 14,
                    marginTop: 2,
                  }}>
                  {t('partnerHub.welcomeBack', {
                    name: currentUser?.firstName?.trim() || t('partnerHub.partner'),
                  })}
                </Text>
              </View>
              <TouchableOpacity
                accessibilityLabel={t('profile.settings')}
                accessibilityRole="button"
                onPress={() => (navigation as any).navigate('Settings')}
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  backgroundColor: 'rgba(255,255,255,0.25)',

                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Ionicons name="settings-outline" size={20} color={hex.onHeader} />
              </TouchableOpacity>
            </View>
          )}
          <PillRow isWebLayout={isWebLayout}>
            {pills.map((stat) => (
              <View
                key={stat.id}
                style={{
                  backgroundColor: isWebLayout ? cardBg : 'rgba(255,255,255,0.2)',
                  borderWidth: isWebLayout ? 1 : 0,
                  borderColor: hex.border,
                  flexGrow: isWebLayout ? 1 : 0,
                  flexBasis: isWebLayout ? 180 : undefined,
                  borderRadius: 14,
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  minWidth: 150,
                }}>
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 10,
                    backgroundColor: isWebLayout ? hex.chipBg : 'rgba(255,255,255,0.3)',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                  <Ionicons
                    name={stat.icon}
                    size={18}
                    color={isWebLayout ? BRAND_GREEN : hex.onHeader}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text
                      style={{
                        color: isWebLayout ? hex.text : hex.onHeader,
                        fontSize: 18,
                        fontWeight: '700',
                      }}>
                      {stat.value}
                    </Text>
                    {stat.change && (
                      <View
                        style={{
                          backgroundColor: 'rgba(255,255,255,0.3)',
                          borderRadius: 6,
                          paddingHorizontal: 5,
                          paddingVertical: 1,
                        }}>
                        <Text style={{ color: hex.onHeader, fontSize: 10, fontWeight: '600' }}>
                          {stat.change}
                        </Text>
                      </View>
                    )}
                  </View>
                  <Text
                    style={{
                      color: isWebLayout ? hex.subtext : hex.onHeader,
                      fontSize: 11,
                      marginTop: 1,
                    }}>
                    {stat.label}
                  </Text>
                </View>
              </View>
            ))}
          </PillRow>
        </>
      }>
      <View style={{ flex: 1, overflow: 'hidden' }}>
        {/* Padding only — ScreenLayout caps and centres the column, and its body container is
            deliberately unpadded so screens keep owning their own gutters. */}
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={
            isWebLayout ? { paddingBottom: 40 } : { paddingBottom: tabBarSpacing }
          }>
          {/* ── Paused by an admin ── */}
          {paused && (
            <View
              accessibilityRole="alert"
              style={{
                marginHorizontal: gutter.value,
                marginTop: 24,
                backgroundColor: isDarkMode ? 'rgba(217,119,6,0.14)' : '#FFFBEB',
                borderColor: isDarkMode ? 'rgba(217,119,6,0.4)' : '#FDE68A',
                borderWidth: 1,
                borderRadius: 16,
                padding: 16,
                flexDirection: 'row',
                gap: 12,
              }}>
              <Ionicons name="time-outline" size={22} color="#D97706" style={{ marginTop: 1 }} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: hex.text, fontSize: 15, fontWeight: '700' }}>
                  {t('moderation.hubPausedTitle', { date: formatModerationTime(paused.until) })}
                </Text>
                <Text style={{ color: hex.subtext, fontSize: 13, marginTop: 4, lineHeight: 19 }}>
                  {t('moderation.hubPausedBody')}
                </Text>
                {paused.reason ? (
                  <Text style={{ color: hex.text, fontSize: 13, marginTop: 6, lineHeight: 19 }}>
                    <Text style={{ fontWeight: '600' }}>{t('moderation.reasonLabel')} </Text>
                    {paused.reason}
                  </Text>
                ) : null}
              </View>
            </View>
          )}

          {/* ── Active Live Session banner ── */}
          {hasLiveSession && (
            <TouchableOpacity
              accessibilityRole="button"
              activeOpacity={0.9}
              onPress={() => (navigation as any).navigate('LiveSession', { mode: 'partner' })}
              style={{
                marginHorizontal: gutter.value,
                marginTop: 24,
                backgroundColor: '#EF4444',
                borderRadius: 16,
                padding: 16,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
              }}>
              <View
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 12,
                  backgroundColor: 'rgba(255,255,255,0.25)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <Ionicons name="radio" size={22} color="white" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: 'white', fontSize: 15, fontWeight: '700' }}>
                  {t('partnerHub.serviceInProgress')}
                </Text>
                <Text style={{ color: 'rgba(255,255,255,0.9)', fontSize: 12, marginTop: 2 }}>
                  {t('partnerHub.tapToOpenLive')}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color="white" />
            </TouchableOpacity>
          )}

          {/* ── Setup: nothing a customer can book yet ──
              A partner is invisible until one of their services is active and has working hours,
              and the hub used to open on zeros and quick actions with no word about it: an approved
              partner had to find My Services on their own. */}
          {loaded && hub.bookableServices === 0 && (
            <TouchableOpacity
              accessibilityRole="button"
              activeOpacity={0.85}
              onPress={() =>
                hub.serviceCount === 0
                  ? (navigation as any).navigate('AddEditService', {
                      mode: 'add',
                      serviceProviderId: currentUser?.serviceProviderId,
                    })
                  : (navigation as any).navigate('MyServices')
              }
              className="flex-row items-center rounded-2xl bg-brand-500 p-4"
              style={{ marginHorizontal: gutter.value, marginTop: 24, gap: 12 }}>
              <View className="h-11 w-11 items-center justify-center rounded-xl bg-white/25">
                <Ionicons name="paw" size={22} color={ON_BRAND_GREEN} />
              </View>
              <View className="flex-1">
                <Text className="text-base font-bold text-brand-900">
                  {hub.serviceCount === 0
                    ? t('partnerHub.setupFirstTitle')
                    : t('partnerHub.setupBookableTitle')}
                </Text>
                <Text className="mt-0.5 text-xs text-brand-900/90">
                  {hub.serviceCount === 0
                    ? t('partnerHub.setupFirstBody')
                    : t('partnerHub.setupBookableBody')}
                </Text>
                <Text className="mt-2 text-sm font-semibold text-brand-900">
                  {hub.serviceCount === 0
                    ? t('partnerHub.setupFirstCta')
                    : t('partnerHub.setupBookableCta')}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={ON_BRAND_GREEN} />
            </TouchableOpacity>
          )}

          {/* ── Quick Actions ── */}
          <View style={{ paddingHorizontal: gutter.value, paddingTop: 24 }}>
            <Text
              style={{
                fontSize: 18,
                fontWeight: '700',
                color: isDarkMode ? '#ffffff' : '#111827',
                marginBottom: 14,
              }}>
              {t('partnerHub.quickActions')}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              {QUICK_ACTIONS.map((action) => {
                const isLive = action.id === 'live-session';
                const badgeText = badgeFor(action.id);
                const badgeColor = isLive ? '#EF4444' : '#F97316';
                return (
                  <TouchableOpacity
                    accessibilityRole="button"
                    key={action.id}
                    activeOpacity={0.85}
                    onPress={() =>
                      (navigation as any).navigate(
                        action.route,
                        action.id === 'schedule' || isLive ? { mode: 'partner' } : undefined
                      )
                    }
                    style={{
                      // 47% is two per row on a phone. Kept at that width on a desktop each tile
                      // becomes ~520px wide to hold an icon and two words.
                      width: isWebLayout ? '23%' : '47%',
                      minWidth: isWebLayout ? 180 : undefined,
                      flexGrow: isWebLayout ? 1 : 0,
                      backgroundColor: cardBg,
                      borderRadius: 16,
                      padding: 16,
                      shadowColor: '#000',
                      shadowOffset: { width: 0, height: 1 },
                      shadowOpacity: isDarkMode ? 0 : 0.05,
                      shadowRadius: 3,
                      elevation: 2,
                      borderWidth: 1,
                      borderColor: isLive && hasLiveSession ? '#EF4444' : borderColor,
                    }}>
                    {/* Badge */}
                    {badgeText && (
                      <View
                        style={{
                          position: 'absolute',
                          top: 10,
                          right: 10,
                          backgroundColor: badgeColor,
                          borderRadius: 8,
                          paddingHorizontal: 7,
                          paddingVertical: 2,
                        }}>
                        <Text style={{ color: 'white', fontSize: 10, fontWeight: '600' }}>
                          {badgeText}
                        </Text>
                      </View>
                    )}

                    {/* Icon */}
                    <View
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 12,
                        backgroundColor: action.iconBg,
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginBottom: 10,
                      }}>
                      <Ionicons name={action.icon} size={22} color={action.iconColor} />
                    </View>

                    <Text
                      style={{
                        fontSize: 14,
                        fontWeight: '600',
                        color: isDarkMode ? '#ffffff' : '#111827',
                        marginBottom: 3,
                      }}>
                      {t(action.titleKey as any)}
                    </Text>
                    <Text
                      style={{
                        fontSize: 11,
                        color: isDarkMode ? '#6B7280' : '#6B7280',
                        lineHeight: 15,
                      }}>
                      {t(action.subtitleKey as any)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* ── Recent Activity ── */}
          <View style={{ paddingHorizontal: gutter.value, paddingTop: 28 }}>
            <Text
              style={{
                fontSize: 18,
                fontWeight: '700',
                color: isDarkMode ? '#ffffff' : '#111827',
                marginBottom: 14,
              }}>
              {t('partnerHub.recentActivity')}
            </Text>
            <View
              style={{
                backgroundColor: cardBg,
                borderRadius: 16,
                overflow: 'hidden',
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: isDarkMode ? 0 : 0.05,
                shadowRadius: 3,
                elevation: 2,
                borderWidth: 1,
                borderColor: borderColor,
              }}>
              {hub.recent.length === 0 ? (
                <View style={{ paddingHorizontal: 16, paddingVertical: 24, alignItems: 'center' }}>
                  <Text style={{ fontSize: 13, color: '#9CA3AF' }}>
                    {loaded ? t('partnerHub.noRecentActivity') : t('partnerHub.loading')}
                  </Text>
                </View>
              ) : (
                hub.recent.map((item, index) => (
                  <TouchableOpacity
                    key={item.id}
                    // An item about a booking opens it, as a link on the web.
                    {...((item.bookingId
                      ? linkTo(navigation, 'BookingDetails', { bookingId: item.bookingId })
                      : {}) as object)}
                    accessibilityRole={item.bookingId ? 'link' : 'button'}
                    activeOpacity={0.8}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      paddingHorizontal: 16,
                      paddingVertical: 14,
                      borderBottomWidth: index < hub.recent.length - 1 ? 1 : 0,
                      borderBottomColor: activityBorder,
                    }}>
                    <View
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: 12,
                        backgroundColor: item.iconBg,
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginRight: 12,
                      }}>
                      <Ionicons name={item.icon} size={20} color={item.iconColor} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={{
                          fontSize: 14,
                          fontWeight: '500',
                          color: isDarkMode ? '#ffffff' : '#111827',
                        }}>
                        {item.title}
                      </Text>
                      <Text style={{ fontSize: 12, color: '#9CA3AF', marginTop: 2 }}>
                        {item.time}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
                  </TouchableOpacity>
                ))
              )}
            </View>
          </View>

          {/* ── Growth Tip ── */}
          <View style={{ paddingHorizontal: gutter.value, paddingTop: 20 }}>
            <View
              style={{
                backgroundColor: isDarkMode ? '#1e1b4b' : '#EEF2FF',
                borderRadius: 16,
                padding: 16,
                flexDirection: 'row',
                alignItems: 'flex-start',
                gap: 12,
              }}>
              <View
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 12,
                  backgroundColor: isDarkMode ? '#3730a3' : '#C7D2FE',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}>
                <MaterialCommunityIcons name="bullseye-arrow" size={22} color="#6366F1" />
              </View>
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    fontSize: 14,
                    fontWeight: '700',
                    color: isDarkMode ? '#a5b4fc' : '#4338CA',
                    marginBottom: 4,
                  }}>
                  {t('partnerHub.growthTip')}
                </Text>
                <Text
                  style={{
                    fontSize: 13,
                    color: isDarkMode ? '#818CF8' : '#6366F1',
                    lineHeight: 18,
                    marginBottom: 8,
                  }}>
                  {t('partnerHub.growthTipText')}
                </Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() => (navigation as any).navigate('Profile')}>
                  <Text style={{ fontSize: 13, fontWeight: '600', color: hex.link }}>
                    {t('partnerHub.completeProfile')}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </ScrollView>
      </View>
    </ScreenLayout>
  );
}
