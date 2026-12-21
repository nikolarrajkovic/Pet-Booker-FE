import { apiList, apiPage, apiVoid, type ApiRequestOptions, type PagedResult } from './http';

// Every kind of in-app notification the backend can send (swagger enum, NOT exposed via
// /enums — mirrors Domain.NotificationType, complete as of 2026-09).
//
// The KEYS are the backend enum's own member names, and that is load-bearing: a device push
// carries `type.ToString()` in its payload (AppNotificationDispatcher.BuildPushData), so
// `notificationTypeFromName` resolves a pushed type by looking it up here. These are wire
// names, not labels — renaming one silently breaks push routing.
export const NotificationType = {
  /** A customer asked for a booking. Provider-facing: they accept or decline it. */
  BookingRequested: 0,
  /** The provider accepted. Customer-facing. */
  BookingConfirmed: 1,
  /** The service finished — the invitation to leave a review. Customer-facing. */
  ServiceCompleted: 2,
  /** An admin approved / declined the partner application. Provider-facing; { serviceProviderId }. */
  ServiceProviderApproved: 3,
  ServiceProviderDeclined: 4,
  /** An admin ruled on one uploaded certificate. Provider-facing; { certificateId }. */
  CertificateApproved: 5,
  CertificateDeclined: 6,
  /** Moderation rejected the review its author wrote. Author-facing; { reviewId }. */
  ReviewDeclined: 7,
  /** The provider turned the request down. Customer-facing. */
  BookingDeclined: 8,
  /** The provider started a live-tracked (Walker/Transporter) service — dataJson
   *  carries { bookingId, sessionId }; deep-link to LiveSession (user mode). */
  LiveTrackingStarted: 9,
  /** 24h / 1h before the appointment, to BOTH sides; { bookingId, offset }. */
  BookingReminder: 10,
  /** The customer called it off before it ran. Provider-facing — their slot is free again. */
  BookingCancelled: 11,
  /** Non-tracked services get this instead of LiveTrackingStarted. */
  ServiceStarted: 12,
  /** The provider re-priced the booking before confirming. Customer-facing. */
  BookingPriceAdjusted: 13,
  /** A receipt — money has been taken. Sent to both sides. */
  PaymentReceived: 14,
  // A direct message arrived — dataJson carries { conversationId, messageId }. Deliberately
  // kept OUT of the inbox and its badge: chat has its own inbox and its own unread count, and
  // filing every message in the notification feed buries the booking events it exists for.
  // It still arrives as a live toast, which is what carries the user into the thread.
  NewChatMessage: 15,
  /** The customer edited a booking the provider had already agreed to. Provider-facing: they
   *  signed up for the OLD terms, so they are told to re-check the new ones. */
  BookingUpdated: 16,
  /** A review of the provider passed moderation and is now on their profile. Provider-facing;
   *  { reviewId, serviceId }. */
  ReviewReceived: 17,
  /** The author's own review passed moderation and is now live. Author-facing;
   *  { reviewId, serviceId }. The mirror of ReviewDeclined. */
  ReviewApproved: 18,
  /** Money is now owed and payable — the deposit once the provider confirms, the balance once
   *  the service ends. Customer-facing, and the ask where PaymentReceived is the receipt. */
  PaymentDue: 19,
  /** The admin moderation queues are not empty — one rolled-up digest, admin-facing;
   *  { providers, certificates, reviews }. In-app only: never pushed, never emailed. */
  AdminPendingQueue: 20,
  /** Every admin queue is empty again. Sent once on the transition, so the digest thread ends
   *  with an answer instead of just going quiet. */
  AdminQueueCleared: 21,
  /** A completed booking the customer never rated. ServiceCompleted already invited the review,
   *  but it is marked read the moment the rating modal opens — this is the one follow-up.
   *  Customer-facing; { bookingId }, and it opens the same modal. */
  ReviewReminder: 22,
  /** A provider certificate is approaching its expiry date. Provider-facing;
   *  { certificateId, serviceProviderId }. */
  CertificateExpiring: 23,
  /** A confirmed booking whose deposit is still unpaid with the date approaching.
   *  Customer-facing; { bookingId }. */
  PaymentOverdue: 24,
  /** A booking request the provider has not answered. Sent to BOTH sides; { bookingId }. */
  BookingRequestStale: 25,
  /** A pet owner sent a group request ("ask several providers") that this provider is named on
   *  or matches. Provider-facing; { groupBookingRequestId, serviceType }. In-app + push, no email
   *  for now. First to accept gets the booking, so it routes to the Group requests inbox. */
  GroupBookingRequested: 26,
  /** An admin paused the partner until a date, with a reason. Partner-facing; { serviceProviderId }. */
  ProviderTimedOut: 27,
  /** The admin lifted that pause early. Partner-facing; { serviceProviderId }. */
  ProviderTimeoutLifted: 28,
  /** An admin banned the partner. Mostly read by email: a banned partner can't sign in. */
  ProviderBanned: 29,
  /** The ban was lifted. Partner-facing; { serviceProviderId }. */
  ProviderUnbanned: 30,
  /** A paid booking was called off and its payments went back. Customer-facing; { bookingId }. */
  PaymentRefunded: 31,
  /** A paid booking expired without taking place and its payments went back. Customer-facing;
   *  { bookingId }. Its own type because "was cancelled" is untrue of it. */
  ExpiredBookingRefunded: 32,
  /** The customer cancelled after paying the deposit, so the provider keeps it (anything paid
   *  beyond it went back). Customer-facing; { bookingId }. App review G5. */
  DepositRetained: 33,
  /** The provider recorded that the customer did not turn up; the deposit is kept. Customer-facing;
   *  { bookingId }. App review G6. */
  CustomerNoShow: 34,
  /** GroupBookingRequested for an "as soon as possible" request: needed now, open until a
   *  deadline. Provider-facing; same data, same inbox. In-app + push, no email. */
  GroupBookingRequestedAsap: 35,
  /** The owner's group request closed with no provider accepting it; { groupBookingRequestId }.
   *  Customer-facing, in-app + push. Opens My group requests, where it can be sent again. */
  GroupBookingRequestExpired: 36,
  // ── App review 2026-11-13, findings 17–29; every one carries { bookingId } ──────────────
  /** A request reached its start unanswered. Customer-facing. */
  BookingRequestExpired: 37,
  /** The same, partner-facing: a request they never answered has gone. */
  BookingRequestMissed: 38,
  /** A confirmed booking reached its end unstarted; what was paid comes back. Customer-facing. */
  BookingNotStarted: 39,
  /** The same, partner-facing: record a no-show by the deadline, or it is refunded. */
  BookingNotStartedProvider: 40,
  /** A started service is past its end; it closes by itself 12 h after. Partner-facing. */
  ServiceOverdue: 41,
  /** A started service nobody ended was completed automatically. Partner-facing. */
  ServiceAutoCompleted: 42,
  /** The balance after a card service is still unpaid. Customer-facing, also emailed. */
  BalanceOverdue: 43,
  /** The customer reported the partner never came. To the partner and the admins. */
  ProviderNoShowReported: 44,
  /** The partner asked for a higher price; the customer accepts or declines. */
  PriceChangeProposed: 45,
  /** The customer accepted the higher price, which confirmed the booking. Partner-facing. */
  PriceChangeAccepted: 46,
  /** One side asked to move the booking; to the other side. */
  BookingTimeProposed: 47,
  /** The booking moved to another time. */
  BookingTimeChanged: 48,
  /** The new time was declined; the booking stays as it was. */
  BookingTimeDeclined: 49,
  /** The partner picked the pet up / dropped it off. Customer-facing. */
  PetPickedUp: 50,
  PetDroppedOff: 51,
  /** Support settled a booking (called off, completed, a no-show), with its reason. Both sides. */
  BookingChangedBySupport: 52,
  // ── Adoption (Community); each carries { adoptionListingId }, and { adoptionRequestId } when
  //    it is about a request ──────────────────────────────────────────────────────────────────
  /** An admin approved the member's listing. To the lister. */
  AdoptionListingApproved: 53,
  /** An admin declined the listing (needs changes, or taken down), with the reason. To the lister. */
  AdoptionListingDeclined: 54,
  /** Someone asked to adopt the member's animal. To the lister. */
  AdoptionRequestReceived: 55,
  /** The requester withdrew (or blocked the lister, or their account closed). To the lister. */
  AdoptionRequestWithdrawn: 56,
  /** The lister accepted: both contacts are visible now. To the requester. */
  AdoptionRequestAccepted: 57,
  /** The lister declined or released the request. To the requester. */
  AdoptionRequestDeclined: 58,
  /** The listing closed (adopted by someone else, withdrawn, its lister gone). To each requester. */
  AdoptionListingClosed: 59,
  /** The lister marked the adoption as done. To the adopter. */
  AdoptionCompleted: 60,
  /**
   * A moderator decided a case the member reported (BE-F2): one neutral "report reviewed" that
   * names no outcome, once per decision, on any kind of content. In-app and push, never e-mailed.
   * Its payload carries `contentReportId`. There is no member screen for one's own reports, so it
   * opens nothing more than the notifications list.
   */
  ContentReportResolved: 62,
  /**
   * Community (53–73 are the Community plan's numbers). A due item on a pet's health record is a
   * week away; to the pet's owner, once per due date. Names the pet and the date only, never the
   * treatment. Its payload carries `petId` and `petHealthRecordId`. The plan's overdue notice (70)
   * was cut (D25), so the backend has no such type.
   */
  HealthRecordDueSoon: 63,
  /**
   * The forum (Community, FE-F1): another member replied on the member's topic, the first reply
   * they haven't seen; later replies send nothing until they open the topic. In-app and push,
   * never e-mailed. Its payload carries `forumTopicId` and `forumReplyId`.
   */
  ForumReplyOnYourTopic: 64,
  /**
   * A moderator hid or removed the member's topic or reply, with a reason (BE-F2). Its payload
   * carries `forumTopicId` and `forumReplyId` (0 for a topic).
   */
  ForumContentHidden: 65,
  /**
   * Moderators took a listing down, or closed a request after a report: a safety notice to the
   * requesters (adoption is free, report anyone who asked for money). It carries no listing text
   * and opens the request page, whose banner says what happened.
   */
  AdoptionListingRemoved: 66,
  /**
   * The adoption follow-ups (BE-7), to the lister, in-app and push, never e-mailed, 09:00–20:00:
   * requests on their listing have waited 3 days for an answer (again at most weekly). Its payload
   * carries `adoptionListingId`; it opens the requests received for that listing.
   */
  AdoptionRequestStale: 67,
  /**
   * An accepted request is still open 14 and 28 days later: mark the adoption as done or release
   * the request. Its payload carries `adoptionListingId` and `adoptionRequestId`.
   */
  AdoptionHandoverReminder: 68,
  /**
   * The listing hasn't been confirmed as still available for 30 days; at 45 it leaves the public
   * list until the lister confirms it. Its payload carries `adoptionListingId`.
   */
  AdoptionListingExpiring: 69,
  /**
   * Fostering (FE-FO2): something changed in a stay, told to the other side: the lister extended
   * or ended it, the carer can't continue, or one side's account closed. The server words it by
   * what changed. Its payload carries `adoptionListingId` and `adoptionRequestId`.
   */
  FosterStayChanged: 72,
  /**
   * A stay ends within a week, then (while the animal is still with the carer) every 14 days once
   * the date has passed; to both sides, in-app and push, never e-mailed. Its payload carries
   * `adoptionListingId` and `adoptionRequestId`.
   */
  FosterEndingSoon: 73,
  /**
   * Reports have waited past the moderation deadline (BE-M2, README D28): to every admin, once per
   * report, by push and e-mail. Its data carries the count. Opens the reports queue.
   */
  ContentReportOverdue: 74,
  /**
   * A booking was called off because the one it was linked to in the same checkout was declined or
   * not answered (2026-12-21). To the customer (naming that booking) and to the partner (ForProvider,
   * never naming it). In-app and push.
   */
  LinkedBookingCalledOff: 75,
  LinkedBookingCalledOffForProvider: 76,
} as const;

/**
 * Resolves the numeric type behind a pushed notification's `type`, which arrives as the backend
 * enum's member name ("BookingConfirmed"), not a number. Unknown names — a type added to the
 * backend since this build shipped — resolve to null, and callers fall back to routing by the
 * ids in the payload rather than dropping the notification.
 */
export function notificationTypeFromName(name: unknown): number | null {
  if (typeof name !== 'string') return null;
  const value = (NotificationType as Record<string, number | undefined>)[name];
  return typeof value === 'number' ? value : null;
}

/**
 * Types the notification inbox does not show. Not a general mute list — a type belongs here only
 * when the app surfaces it somewhere better, as chat does with its own inbox.
 *
 * The SERVER applies the same exclusion (NotificationFeed / SearchAppNotificationsQuery: any
 * search that does not name a Type filters these out), so this is the client-side half for the
 * one path the server can't filter — a live SignalR push, which arrives whatever its type.
 */
const INBOX_HIDDEN_TYPES: number[] = [NotificationType.NewChatMessage];

/** Whether a notification belongs in the inbox feed (and therefore in its unread badge). */
export function isInboxNotification(n: AppNotificationDto): boolean {
  return !INBOX_HIDDEN_TYPES.includes(n.type);
}

/** A single in-app notification (read shape from GET /api/app-notifications). */
export type AppNotificationDto = {
  id: number;
  userId: number;
  providerProfileId?: number | null;
  type: number; // NotificationType
  title: string;
  message: string;
  dataJson?: string | null; // e.g. '{"bookingId":4030}'
  paramsJson?: string | null; // dynamic text tokens, e.g. '{"ProviderName":"…"}'
  isRead: boolean;
  readAt?: string | null;
  createdAt: string; // ISO date-time
};

export type GetAppNotificationsParams = {
  userId?: number;
  isRead?: boolean;
  type?: number;
  page?: number;
  perPage?: number;
};

/** Shared request options for the list shapes below — one place for the filter names. */
function notificationsRequest(params?: GetAppNotificationsParams): ApiRequestOptions {
  return {
    query: {
      UserId: params?.userId,
      IsRead: params?.isRead,
      Type: params?.type,
      Page: params?.page ?? 1,
      PerPage: params?.perPage ?? 50,
    },
    fallback: 'Failed to load notifications.',
    context: 'getAppNotifications',
  };
}

/** Returns the user's in-app notifications (newest first as served by the API). */
export function getAppNotifications(
  params?: GetAppNotificationsParams
): Promise<AppNotificationDto[]> {
  return apiList<AppNotificationDto>('/api/app-notifications', notificationsRequest(params));
}

/**
 * One page of notifications, with the counts needed to fetch the next — for `usePagedList`.
 * A notification feed grows without limit, so the un-paged variant above only ever shows the
 * newest page.
 */
export function getAppNotificationsPage(
  params?: GetAppNotificationsParams
): Promise<PagedResult<AppNotificationDto>> {
  return apiPage<AppNotificationDto>('/api/app-notifications', notificationsRequest(params));
}

/**
 * Cheap unread-count probe — asks for a single row and reads the wrapper's `totalItems`
 * rather than the page itself. `extractPage` falls back to the item count for a response
 * with no counts, so this stays correct against a bare-array endpoint.
 */
async function countNotifications(params: GetAppNotificationsParams): Promise<number> {
  const page = await apiPage<AppNotificationDto>('/api/app-notifications', {
    ...notificationsRequest({ ...params, page: 1, perPage: 1 }),
    fallback: 'Failed to load unread count.',
    context: 'getUnreadNotificationCount',
  });
  return page.totalItems;
}

/**
 * Unread rows the BELL stands for — everything the inbox will actually show.
 *
 * A plain unread count, because the server's own feed exclusion has already removed the hidden
 * types from any search that doesn't name one (see INBOX_HIDDEN_TYPES). This used to subtract a
 * second, explicitly-typed count of the hidden rows, which excluded them TWICE and left the bell
 * reading low by however many unread chat messages the user had.
 */
export function getUnreadNotificationCount(userId: number): Promise<number> {
  return countNotifications({ userId, isRead: false });
}

/**
 * One page of the inbox feed.
 *
 * The server already leaves the hidden types out of an un-typed search, so `totalItems` and
 * `hasMore` are correct as they come. The client-side filter stays as the guard for the row the
 * server never sees: a live SignalR push is delivered whatever its type, and the inbox appends
 * those to the same list.
 */
export async function getInboxNotificationsPage(
  params?: GetAppNotificationsParams
): Promise<PagedResult<AppNotificationDto>> {
  const page = await getAppNotificationsPage(params);
  return { ...page, items: page.items.filter(isInboxNotification) };
}

// The write DTO only accepts { id, isRead } — the server stamps readAt itself
// (verified live). Everything else is read-only.
export function markNotificationRead(id: number, isRead = true): Promise<void> {
  return apiVoid(`/api/app-notifications/${id}`, {
    method: 'PUT',
    body: { id, isRead },
    fallback: 'Failed to update notification.',
    context: 'markNotificationRead',
  });
}

/**
 * Marks every unread notification in the caller's feed read, in one request
 * (`POST /api/app-notifications/read-all`). It used to send one PUT per unread row on the page
 * on screen, so past one page the rest stayed unread and the bell kept its count.
 */
export function markAllNotificationsRead(): Promise<void> {
  return apiVoid('/api/app-notifications/read-all', {
    method: 'POST',
    fallback: 'Failed to update notifications.',
    context: 'markAllNotificationsRead',
  });
}

/**
 * Everything a notification's payload can point at, from either transport.
 *
 * The two arrive differently — an in-app notification carries a numeric `type` plus a `dataJson`
 * string, a device push a flat data bag whose `type` is the enum's NAME — so both are normalized
 * into this one shape and routed by the single table in `navigation/notificationRoute`. When the
 * two were parsed separately they could disagree, and the same notification opened a different
 * screen depending on whether the app happened to be running.
 *
 * Which ids a type carries is decided by its backend handler; see the per-type notes on
 * `NotificationType`. Anything absent is null, never guessed.
 */
export type NotificationPayload = {
  type: number | null;
  /** The AppNotification row itself, so a tap can mark it read. */
  notificationId: number | null;
  bookingId: number | null;
  conversationId: number | null;
  serviceId: number | null;
  reviewId: number | null;
  certificateId: number | null;
  serviceProviderId: number | null;
  /** Health records (Community): the pet and the record a reminder is about. */
  petId: number | null;
  petHealthRecordId: number | null;
  /** Adoption (Community): the listing, and the request when the notification is about one. */
  adoptionListingId: number | null;
  adoptionRequestId: number | null;
  /** The forum (Community): the topic, and the reply when the notification is about one. */
  forumTopicId: number | null;
  forumReplyId: number | null;
  /** Moderation (Community): the member's report a decision closed. */
  contentReportId: number | null;
};

/** Reads one id out of a payload bag, accepting the numeric strings a push may deliver. */
function payloadId(data: Record<string, unknown> | undefined, key: string): number | null {
  const raw = data?.[key];
  const id = typeof raw === 'string' ? Number(raw) : raw;
  return typeof id === 'number' && Number.isFinite(id) && id > 0 ? id : null;
}

function toPayload(
  type: number | null,
  notificationId: number | null,
  data: Record<string, unknown> | undefined
): NotificationPayload {
  return {
    type,
    notificationId,
    bookingId: payloadId(data, 'bookingId'),
    conversationId: payloadId(data, 'conversationId'),
    serviceId: payloadId(data, 'serviceId'),
    reviewId: payloadId(data, 'reviewId'),
    certificateId: payloadId(data, 'certificateId'),
    serviceProviderId: payloadId(data, 'serviceProviderId'),
    petId: payloadId(data, 'petId'),
    petHealthRecordId: payloadId(data, 'petHealthRecordId'),
    adoptionListingId: payloadId(data, 'adoptionListingId'),
    adoptionRequestId: payloadId(data, 'adoptionRequestId'),
    forumTopicId: payloadId(data, 'forumTopicId'),
    forumReplyId: payloadId(data, 'forumReplyId'),
    contentReportId: payloadId(data, 'contentReportId'),
  };
}

/** Parses a stored notification's `dataJson` (malformed JSON reads as an empty payload). */
export function notificationPayload(n: AppNotificationDto): NotificationPayload {
  let data: Record<string, unknown> | undefined;
  try {
    data = n.dataJson ? JSON.parse(n.dataJson) : undefined;
  } catch {
    data = undefined;
  }
  return toPayload(n.type, n.id, data);
}

/**
 * Parses a device push's `data` bag. `type` is the enum's member name there, not a number —
 * `notificationTypeFromName` resolves it, and an unrecognised one leaves `type` null so routing
 * falls back to whichever ids the payload does carry.
 */
export function pushNotificationPayload(
  data: Record<string, unknown> | undefined
): NotificationPayload {
  return toPayload(notificationTypeFromName(data?.type), payloadId(data, 'notificationId'), data);
}

/** Safely pulls the bookingId out of a notification's dataJson payload, if any. */
export function notificationBookingId(n: AppNotificationDto): number | null {
  return notificationPayload(n).bookingId;
}
