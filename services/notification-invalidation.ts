import { NotificationType, notificationTypeFromName } from './app-notifications';

/**
 * Which cached resources a live notification has just made wrong.
 *
 * Refreshing on focus fixes a screen you come back to; it can do nothing for a screen you are
 * **sitting on** while the other side acts — the provider confirms the booking you are looking at,
 * the admin approves your application, the balance falls due. There is no navigation event there
 * to hang a refresh on, and that case is most of what "it was updated simultaneously" means.
 *
 * The push that already arrives for every one of those events is the signal. The backend sends it
 * to the party whose obligations changed, which is exactly the party whose screen is stale, so
 * mapping it to the resources it touched turns the existing notification channel into live
 * invalidation — no polling, and no second socket.
 *
 * The inbox itself is always included: a notification arriving IS a change to the feed.
 */
export function resourcesForNotification(notification: { type?: unknown }): string[] {
  const type = resolveNotificationType(notification.type);
  const resources = new Set<string>(['app-notifications']);

  switch (type) {
    case NotificationType.BookingRequested:
    case NotificationType.BookingConfirmed:
    case NotificationType.BookingDeclined:
    case NotificationType.BookingCancelled:
    case NotificationType.BookingUpdated:
    case NotificationType.BookingPriceAdjusted:
    case NotificationType.BookingReminder:
    case NotificationType.BookingRequestStale:
    case NotificationType.ServiceStarted:
    case NotificationType.ServiceCompleted:
    case NotificationType.LiveTrackingStarted:
    case NotificationType.BookingRequestExpired:
    case NotificationType.BookingRequestMissed:
    case NotificationType.ServiceOverdue:
    case NotificationType.PriceChangeAccepted:
    case NotificationType.BookingTimeProposed:
    case NotificationType.BookingTimeChanged:
    case NotificationType.BookingTimeDeclined:
    case NotificationType.PetPickedUp:
    case NotificationType.PetDroppedOff:
    case NotificationType.BookingChangedBySupport:
      resources.add('bookings');
      break;

    // Money moved or is now owed: the booking's payment summary and both dashboards change.
    case NotificationType.PaymentReceived:
    case NotificationType.PaymentDue:
    case NotificationType.PaymentOverdue:
    case NotificationType.PaymentRefunded:
    case NotificationType.ExpiredBookingRefunded:
    case NotificationType.DepositRetained:
    case NotificationType.CustomerNoShow:
    case NotificationType.BookingNotStarted:
    case NotificationType.BookingNotStartedProvider:
    case NotificationType.ServiceAutoCompleted:
    case NotificationType.BalanceOverdue:
    case NotificationType.ProviderNoShowReported:
    case NotificationType.PriceChangeProposed:
      resources.add('payments');
      resources.add('bookings');
      break;

    // Moderation published or withdrew a review — it moves the rating on the service row and the
    // provider profile, not just the review list.
    case NotificationType.ReviewApproved:
    case NotificationType.ReviewDeclined:
    case NotificationType.ReviewReceived:
    case NotificationType.ReviewReminder:
      resources.add('reviews');
      break;

    // The application or a certificate was ruled on: approval is what makes a provider publicly
    // bookable, so the catalogue changes too (the fan-out in cache.ts carries that).
    case NotificationType.ServiceProviderApproved:
    case NotificationType.ServiceProviderDeclined:
    case NotificationType.CertificateApproved:
    case NotificationType.CertificateDeclined:
    case NotificationType.CertificateExpiring:
    // A timeout or ban changes whether the partner is listed and bookable, and the hub's banner.
    case NotificationType.ProviderTimedOut:
    case NotificationType.ProviderTimeoutLifted:
    case NotificationType.ProviderBanned:
    case NotificationType.ProviderUnbanned:
      resources.add('service-providers');
      break;

    // The admin queue digest: whatever is waiting is waiting on these two screens.
    case NotificationType.AdminPendingQueue:
    case NotificationType.AdminQueueCleared:
      resources.add('service-providers');
      resources.add('reviews');
      resources.add('adoption-listings');
      break;

    // Adoption: a decision on a listing moves the listing; anything about a request moves the
    // requests (and, by the cache fan-out, their listings: reserved, available, adopted).
    // "Still available?" (69): the listing's freshness line and My listings' confirm row.
    case NotificationType.AdoptionListingApproved:
    case NotificationType.AdoptionListingDeclined:
    case NotificationType.AdoptionListingExpiring:
      resources.add('adoption-listings');
      break;
    // The follow-ups about waiting (67) and accepted (68) requests re-read the requests.
    case NotificationType.AdoptionRequestReceived:
    case NotificationType.AdoptionRequestWithdrawn:
    case NotificationType.AdoptionRequestAccepted:
    case NotificationType.AdoptionRequestDeclined:
    case NotificationType.AdoptionRequestStale:
    case NotificationType.AdoptionHandoverReminder:
      resources.add('adoption-requests');
      break;
    case NotificationType.AdoptionListingClosed:
    case NotificationType.AdoptionCompleted:
    case NotificationType.AdoptionListingRemoved:
    // A stay changed (its dates, its end, the listing relisted or adopted) or ends soon (the hub's
    // and the Fostering tab's counts).
    case NotificationType.FosterStayChanged:
    case NotificationType.FosterEndingSoon:
      resources.add('adoption-requests');
      resources.add('adoption-listings');
      break;

    // A reply on the member's topic, or a moderator's hide: the topic list, the topic and its
    // replies (the counts, "{n} new", the hidden banner).
    case NotificationType.ForumReplyOnYourTopic:
    case NotificationType.ForumContentHidden:
      resources.add('forum-topics');
      resources.add('forum-replies');
      break;

    // Reports waiting past their deadline: the reports queue and its counts. A decision on the
    // member's report: their reports (the per-caller "already reported" state).
    case NotificationType.ContentReportOverdue:
    case NotificationType.ContentReportResolved:
      resources.add('content-reports');
      break;

    case NotificationType.NewChatMessage:
      resources.add('chat');
      break;

    // A group request landed in the provider's inbox.
    case NotificationType.GroupBookingRequested:
    case NotificationType.GroupBookingRequestedAsap:
    // ...or one of the owner's closed unanswered.
    case NotificationType.GroupBookingRequestExpired:
      resources.add('group-booking-requests');
      break;

    // A health item came due: the record's due state, the pet's timeline and the hub line.
    case NotificationType.HealthRecordDueSoon:
      resources.add('pet-health-records');
      break;

    // A type this build has not heard of — the inbox alone. Guessing wider would refresh screens
    // for an event we cannot describe.
    default:
      break;
  }

  return [...resources];
}

/**
 * The two channels spell `type` differently and this has to read both.
 *
 * A SignalR `NotificationReceived` carries the REST shape, where `type` is the enum's NUMBER; a
 * device push carries a string data bag, where it is the member NAME. Resolving only the name —
 * which is what `notificationTypeFromName` alone does — silently returned null for every live
 * push, so the notification badge moved while the screen behind it kept its stale booking.
 * Verified against the running stack.
 */
function resolveNotificationType(value: unknown): number | null {
  if (typeof value === 'number') return value;
  return notificationTypeFromName(value);
}
