import {
  NotificationType,
  notificationPayload,
  type AppNotificationDto,
  type NotificationPayload,
} from '../services/app-notifications';
import { navigateFromOutside, navigationRef } from './navigationRef';

/**
 * Where a notification leads when it is tapped.
 *
 * One definition serves both taps that can happen: the in-app toast and the OS push. They used to
 * be able to disagree — the push path routed on the ids alone, so a "service completed" push
 * opened the booking while the same notification tapped in the app offered the review modal — and
 * that is the sort of difference nobody notices until a user reports that the same notification
 * goes to two different places depending on whether the app was open. Both now normalize into a
 * `NotificationPayload` and come through `routeForPayload` below.
 *
 * A route is a LIST of screens, not one, so a screen opened from a notification can have its
 * natural parent behind it rather than dropping the user somewhere with nowhere to go but out:
 * a thread gets its inbox, a provider's screen gets the Partner tab. Note that on web the pushes
 * land in a single history entry, so browser Back returns to wherever the user was rather than
 * stepping through the parent; the destination is the same either way, which is what the tap
 * promised.
 */
export type NotificationRoute = { name: string; params?: object }[];

export type NotificationRouteOptions = {
  /**
   * Set by the inbox, which has already offered the review modal itself. Without it a "service
   * completed" notification routes to the inbox so the modal can be offered there — which from
   * the inbox is a no-op, leaving a tap that appears to do nothing.
   */
  reviewHandled?: boolean;
};

/** The Partner tab, as the parent of every provider-facing destination. */
const PARTNER_TAB = { name: 'MainTabs', params: { screen: 'PartnerHub' } };

/** A thread, with the inbox behind it — or the inbox alone when no thread was named. */
function chatRoute(conversationId: number | null): NotificationRoute {
  return conversationId
    ? [{ name: 'Messages' }, { name: 'Chat', params: { conversationId } }]
    : [{ name: 'Messages' }];
}

/** The booking recap, or the feed when the payload named no booking. */
function bookingRoute(bookingId: number | null): NotificationRoute {
  return bookingId
    ? [{ name: 'BookingDetails', params: { bookingId } }]
    : [{ name: 'Notifications' }];
}

/** My adoptions on a tab, with a listing or a request behind it when the payload names one. */
function adoptionListingRoute(listingId: number | null): NotificationRoute {
  const mine = { name: 'MyAdoptions', params: { tab: 'listings' } };
  return listingId ? [mine, { name: 'AdoptionListingDetail', params: { listingId } }] : [mine];
}
function adoptionRequestRoute(
  tab: 'received' | 'sent' | 'fostering',
  requestId: number | null
): NotificationRoute {
  const mine = { name: 'MyAdoptions', params: { tab } };
  return requestId ? [mine, { name: 'AdoptionRequestDetail', params: { requestId } }] : [mine];
}

/**
 * The one routing table, keyed by notification type.
 *
 * Types not listed fall through to routing by whichever id the payload carries — which is also
 * what happens for a type this build has never heard of, so a notification added to the backend
 * after release still opens its booking or its thread instead of being swallowed.
 */
export function routeForPayload(
  p: NotificationPayload,
  options: NotificationRouteOptions = {}
): NotificationRoute {
  switch (p.type) {
    // ── Customer-facing ───────────────────────────────────────────────────────────────────
    // A live-tracked service is watched on the map, not read about in a booking summary.
    case NotificationType.LiveTrackingStarted:
      return [{ name: 'LiveSession', params: { mode: 'user' } }];

    // "Service completed" is an invitation to review, and the inbox is the only place that can
    // offer the modal — it auto-opens for exactly this notification. Once the inbox has tried
    // (and the booking turns out to be reviewed already) the booking itself is the destination.
    // The review nudge is the same invitation, one follow-up later, so it routes identically —
    // ServiceCompleted is marked read the moment the modal opens, which is why a customer who
    // dismisses it needs a second ask at all.
    case NotificationType.ServiceCompleted:
    case NotificationType.ReviewReminder:
      return options.reviewHandled ? bookingRoute(p.bookingId) : [{ name: 'Notifications' }];

    // Moderation ruled on the review this user wrote. Approved, it is live on the service page;
    // declined, there is nothing to show — the message carries the reason, so the feed is the
    // honest destination.
    case NotificationType.ReviewApproved:
      return p.serviceId
        ? [{ name: 'ServiceDetail', params: { serviceId: p.serviceId } }]
        : [{ name: 'Notifications' }];
    case NotificationType.ReviewDeclined:
      return [{ name: 'Notifications' }];

    // ── Provider-facing ───────────────────────────────────────────────────────────────────
    // A request is a decision, not a record: send the provider to the screen with the Accept and
    // Decline buttons rather than to the read-only recap.
    case NotificationType.BookingRequested:
      return [PARTNER_TAB, { name: 'NewRequests' }];

    // Same reasoning for a group request — and more urgent, since the first provider to accept
    // gets it: straight to the inbox with the Accept button.
    case NotificationType.GroupBookingRequested:
    case NotificationType.GroupBookingRequestedAsap:
      return [PARTNER_TAB, { name: 'GroupRequests' }];

    // The terms changed under a provider who had already agreed to them, or the slot came back.
    // Both are things they act on from the hub, so it sits behind the booking.
    case NotificationType.BookingUpdated:
    case NotificationType.BookingCancelled:
    case NotificationType.LinkedBookingCalledOffForProvider:
      return [PARTNER_TAB, ...bookingRoute(p.bookingId)];

    // A review landed on their profile — the service page is where it is now visible.
    case NotificationType.ReviewReceived:
      return p.serviceId
        ? [PARTNER_TAB, { name: 'ServiceDetail', params: { serviceId: p.serviceId } }]
        : [PARTNER_TAB];

    // An approval is the one partner notification with a screen of its own: the celebration +
    // tour. It is opened from here rather than at sign-in, where it used to fire for anyone
    // this device had no "seen" flag for — so a long-approved partner met the confetti on
    // every new browser. The notification only exists once, the moment the decision is made,
    // which is exactly when the tour is worth showing.
    case NotificationType.ServiceProviderApproved:
      return [PARTNER_TAB, { name: 'PartnerWelcome' }];

    // The rest have no screen of their own; the hub is the partner’s home and reflects the new
    // state (an approved partner can list services, a declined one cannot). The notification’s
    // own message carries the decline reason.
    case NotificationType.ServiceProviderDeclined:
    // A timeout or ban (or its lift): the hub carries the paused banner with the date and reason.
    case NotificationType.ProviderTimedOut:
    case NotificationType.ProviderTimeoutLifted:
    case NotificationType.ProviderBanned:
    case NotificationType.ProviderUnbanned:
    case NotificationType.CertificateApproved:
    case NotificationType.CertificateDeclined:
    // An expiring certificate is renewed from the same place it was uploaded.
    case NotificationType.CertificateExpiring:
      return [PARTNER_TAB];

    // ── Admin-facing ──────────────────────────────────────────────────────────────────────
    // The digest reports how full the moderation queues are; the applications screen is where
    // they are actually worked. "All caught up" has nothing to open, so it stays in the feed.
    //
    // AdminNewRequests (admin/requests), NOT NewRequests — that one is the PARTNER's booking
    // request inbox (partner/requests). Sending an admin there showed them "0 pending requests"
    // next to a digest saying 45 were waiting.
    //
    // Since adoption listings joined the digest (adoption-frontend.md §5.3) it opens the Admin
    // Dashboard, whose tiles badge every queue, rather than one of them.
    case NotificationType.AdminPendingQueue:
      return [{ name: 'MainTabs', params: { screen: 'AdminDashboard' } }];
    case NotificationType.AdminQueueCleared:
      return [{ name: 'Notifications' }];

    // ── Adoption (Community) ──────────────────────────────────────────────────────────────
    // A decision on the member's listing: the listing, whose panel says what happened.
    // "Still available?" (69, BE-7) lands there too: the panel's button confirms it.
    case NotificationType.AdoptionListingApproved:
    case NotificationType.AdoptionListingDeclined:
    case NotificationType.AdoptionListingExpiring:
      return adoptionListingRoute(p.adoptionListingId);
    // A request on the member's listing arrived or was withdrawn, or an accepted one still waits
    // for its handover (68): it, among the received ones.
    case NotificationType.AdoptionRequestReceived:
    case NotificationType.AdoptionRequestWithdrawn:
    case NotificationType.AdoptionHandoverReminder:
      return adoptionRequestRoute('received', p.adoptionRequestId);
    // Requests have waited 3 days for an answer (67): the requests received for that listing.
    case NotificationType.AdoptionRequestStale:
      return [
        {
          name: 'MyAdoptions',
          params: p.adoptionListingId
            ? { tab: 'received', listingId: p.adoptionListingId }
            : { tab: 'received' },
        },
      ];
    // An answer to the member's own request, or its listing closed or was removed (66 carries no
    // listing text: the request page's banner says what happened).
    case NotificationType.AdoptionRequestAccepted:
    case NotificationType.AdoptionRequestDeclined:
    case NotificationType.AdoptionListingClosed:
    case NotificationType.AdoptionCompleted:
    case NotificationType.AdoptionListingRemoved:
      return adoptionRequestRoute('sent', p.adoptionRequestId);
    // Fostering (FE-FO2): a stay changed, or ends soon: the stay's page, with the member's stays
    // behind it (either side; one that ended has left that list, but its page still opens).
    case NotificationType.FosterStayChanged:
    case NotificationType.FosterEndingSoon:
      return adoptionRequestRoute('fostering', p.adoptionRequestId);

    // ── Forum (Community) ─────────────────────────────────────────────────────────────────
    // A reply on the member's topic: the topic, newest replies first, with the forum behind it.
    case NotificationType.ForumReplyOnYourTopic:
      return p.forumTopicId
        ? [
            { name: 'Forum' },
            { name: 'ForumTopic', params: { topicId: p.forumTopicId, newest: true } },
          ]
        : [{ name: 'Forum' }];
    // A moderator hid or removed a post of theirs: the topic, whose banner says why (a removed
    // topic lands on its "no longer available" state, which links back to the forum).
    case NotificationType.ForumContentHidden:
      return p.forumTopicId
        ? [{ name: 'Forum' }, { name: 'ForumTopic', params: { topicId: p.forumTopicId } }]
        : [{ name: 'Forum' }];

    // Reports past their deadline: the reports queue.
    case NotificationType.ContentReportOverdue:
      return [{ name: 'AdminContentReports' }];
    // A moderator reviewed the member's report. It names no outcome, and there is no screen of
    // one's own reports, so it stays on the notifications list.
    case NotificationType.ContentReportResolved:
      return [{ name: 'Notifications' }];

    // Nobody took the owner's request: their list, where an expired one can be sent again.
    case NotificationType.GroupBookingRequestExpired:
      return [{ name: 'MyGroupRequests' }];

    // A health item due in a week: the record, with the pet's timeline and the health home
    // behind it (where "Log the next one" is). Without ids, the health home.
    case NotificationType.HealthRecordDueSoon:
      return p.petId && p.petHealthRecordId
        ? [
            { name: 'HealthRecords' },
            { name: 'PetHealth', params: { petId: p.petId } },
            {
              name: 'PetHealthRecordDetail',
              params: { petId: p.petId, recordId: p.petHealthRecordId },
            },
          ]
        : [{ name: 'HealthRecords' }];

    // ── Either side ───────────────────────────────────────────────────────────────────────
    case NotificationType.NewChatMessage:
      return chatRoute(p.conversationId);

    // Confirmed / declined / started / reminded / re-priced / paid / due / overdue / unanswered:
    // the booking recap answers all of them, and it is the same screen for whichever side
    // received it.
    default:
      return p.conversationId ? chatRoute(p.conversationId) : bookingRoute(p.bookingId);
  }
}

/** Resolves a route from a full notification — the in-app toast and inbox path. */
export function routeForNotification(
  n: AppNotificationDto,
  options?: NotificationRouteOptions
): NotificationRoute {
  return routeForPayload(notificationPayload(n), options);
}

/**
 * Walks a resolved route, from outside the navigator.
 *
 * The leading steps are a *synthetic* parent — they exist so a tap that arrives with nothing
 * behind it (a cold start from a device push) still lands somewhere with a way out. When the app
 * is already open there is real history instead, and replaying the parent destroys it: the parent
 * step is usually `MainTabs`, which is already the root of the stack, and navigating to a route
 * that is already in the stack POPS back to it — taking the Notifications screen the user tapped
 * from with it. That is why opening a request from the feed and pressing Back landed on a tab
 * rather than returning to the feed.
 *
 * So: with history, go straight to the destination and let the real history be the way back;
 * without it, walk the whole route and synthesize one.
 */
export function followNotificationRoute(route: NotificationRoute): void {
  if (route.length === 0) return;
  const hasHistory = navigationRef.isReady() && navigationRef.canGoBack();
  const steps = hasHistory ? route.slice(-1) : route;
  steps.forEach((step) => navigateFromOutside(step.name, step.params));
}
