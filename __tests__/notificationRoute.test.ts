import {
  routeForNotification,
  routeForPayload,
  type NotificationRoute,
} from '../navigation/notificationRoute';
import {
  NotificationType,
  notificationPayload,
  pushNotificationPayload,
  type AppNotificationDto,
} from '../services/app-notifications';

/**
 * Where every notification type leads, and the promise that a tap lands in the same place
 * whichever transport delivered it.
 *
 * The two arrive differently — a stored notification has a numeric `type` and a `dataJson`
 * string, a device push a flat bag whose `type` is the backend enum's NAME — and when they were
 * parsed separately they could disagree, which is a bug nobody sees until a user reports that a
 * notification opens a different screen depending on whether the app happened to be running.
 * So the last test here walks the whole enum and asserts the two agree, type by type.
 */

const names = Object.keys(NotificationType) as (keyof typeof NotificationType)[];

/** A stored notification of the given type, carrying every id its handler might send. */
const stored = (
  name: keyof typeof NotificationType,
  data: Record<string, number> = {}
): AppNotificationDto => ({
  id: 7,
  userId: 1,
  type: NotificationType[name],
  title: name,
  message: name,
  dataJson: JSON.stringify(data),
  isRead: false,
  createdAt: '2026-09-01T10:00:00Z',
});

/** The push the backend builds for the same notification: enum NAME, plus the same ids. */
const pushed = (name: keyof typeof NotificationType, data: Record<string, number> = {}) => ({
  type: name,
  notificationId: 7,
  ...data,
});

const routeOf = (r: NotificationRoute) => r.map((s) => s.name);

describe('routeForNotification — one destination per type', () => {
  it('sends a booking request to the screen that can accept it, not the recap', () => {
    // The provider's decision needs the Accept/Decline buttons; BookingDetails is read-only.
    expect(routeOf(routeForNotification(stored('BookingRequested', { bookingId: 3 })))).toEqual([
      'MainTabs',
      'NewRequests',
    ]);
  });

  it('sends a group request to the inbox with the Accept button — the first to accept gets it', () => {
    expect(
      routeOf(routeForNotification(stored('GroupBookingRequested', { groupBookingRequestId: 4 })))
    ).toEqual(['MainTabs', 'GroupRequests']);
  });

  it('watches a live-tracked service on the map rather than reading about it', () => {
    expect(
      routeOf(routeForNotification(stored('LiveTrackingStarted', { bookingId: 3, sessionId: 9 })))
    ).toEqual(['LiveSession']);
  });

  it('sends "service completed" to the inbox, which is the only place that can ask for a review', () => {
    expect(routeOf(routeForNotification(stored('ServiceCompleted', { bookingId: 3 })))).toEqual([
      'Notifications',
    ]);
  });

  it('falls through to the booking once the inbox has already offered the review', () => {
    // What the inbox passes after finding the booking is reviewed already — without it the tap
    // would route to the screen the user is standing on and appear to do nothing.
    const route = routeForNotification(stored('ServiceCompleted', { bookingId: 3 }), {
      reviewHandled: true,
    });
    expect(route).toEqual([{ name: 'BookingDetails', params: { bookingId: 3 } }]);
  });

  it('opens the service page for a review that went live, either side of it', () => {
    const author = routeForNotification(stored('ReviewApproved', { reviewId: 5, serviceId: 8 }));
    expect(author).toEqual([{ name: 'ServiceDetail', params: { serviceId: 8 } }]);
    // The provider gets the same page, with their hub behind it.
    expect(
      routeOf(routeForNotification(stored('ReviewReceived', { reviewId: 5, serviceId: 8 })))
    ).toEqual(['MainTabs', 'ServiceDetail']);
  });

  it('keeps a declined review in the feed, which is where its reason is', () => {
    expect(routeOf(routeForNotification(stored('ReviewDeclined', { reviewId: 5 })))).toEqual([
      'Notifications',
    ]);
  });

  it('lands partner verification decisions on the hub, which has no screen of its own', () => {
    for (const name of [
      'ServiceProviderDeclined',
      'CertificateApproved',
      'CertificateDeclined',
    ] as const) {
      expect(routeOf(routeForNotification(stored(name, { certificateId: 2 })))).toEqual([
        'MainTabs',
      ]);
    }
  });

  it('celebrates an approval, which is the one decision with a screen of its own', () => {
    // The tour used to be opened by a per-device "seen" flag at sign-in, so a partner
    // approved months ago met it again on every new browser. The notification is the
    // server-side record of the moment, and it exists exactly once.
    expect(routeOf(routeForNotification(stored('ServiceProviderApproved', {})))).toEqual([
      'MainTabs',
      'PartnerWelcome',
    ]);
  });

  it('opens a message in its thread, with the inbox behind it', () => {
    expect(routeOf(routeForNotification(stored('NewChatMessage', { conversationId: 4 })))).toEqual([
      'Messages',
      'Chat',
    ]);
  });

  // The review nudge is the same invitation as ServiceCompleted, one follow-up later, so it must
  // reach the inbox — the only screen that can offer the rating modal — rather than the recap.
  it('sends the review nudge to the inbox too, and to the booking once the modal has been offered', () => {
    expect(routeOf(routeForNotification(stored('ReviewReminder', { bookingId: 3 })))).toEqual([
      'Notifications',
    ]);
    expect(
      routeOf(
        routeForNotification(stored('ReviewReminder', { bookingId: 3 }), { reviewHandled: true })
      )
    ).toContain('BookingDetails');
  });

  // The admin digest counts several queues (applications, reviews, adoption listings), so it
  // opens the Admin Dashboard, whose tiles badge each of them. Never 'NewRequests': that is the
  // partner's booking inbox under a confusingly similar name.
  it('sends the admin queue digest to the Admin Dashboard, not the partner inbox', () => {
    expect(routeForNotification(stored('AdminPendingQueue'))).toEqual([
      { name: 'MainTabs', params: { screen: 'AdminDashboard' } },
    ]);
    // Nothing to open once the queue is empty, so it stays in the feed.
    expect(routeOf(routeForNotification(stored('AdminQueueCleared')))).toEqual(['Notifications']);
  });

  it('renews an expiring certificate from the same hub the others use', () => {
    expect(
      routeOf(routeForNotification(stored('CertificateExpiring', { certificateId: 2 })))
    ).toEqual(['MainTabs']);
  });

  it('answers every remaining booking event with the booking recap', () => {
    for (const name of [
      'BookingConfirmed',
      'BookingDeclined',
      'BookingCancelled',
      'BookingReminder',
      'ServiceStarted',
      'BookingPriceAdjusted',
      'BookingUpdated',
      'PaymentReceived',
      'PaymentDue',
      'PaymentOverdue',
      'BookingRequestStale',
    ] as const) {
      expect(routeOf(routeForNotification(stored(name, { bookingId: 3 })))).toContain(
        'BookingDetails'
      );
    }
  });

  it("opens the health record that is due, with the pet's timeline and the health home behind it", () => {
    expect(
      routeForNotification(stored('HealthRecordDueSoon', { petId: 4, petHealthRecordId: 8 }))
    ).toEqual([
      { name: 'HealthRecords' },
      { name: 'PetHealth', params: { petId: 4 } },
      { name: 'PetHealthRecordDetail', params: { petId: 4, recordId: 8 } },
    ]);
    expect(routeOf(routeForNotification(stored('HealthRecordDueSoon')))).toEqual(['HealthRecords']);
  });

  it('opens the topic of a reply newest first, and of a hidden post as it is, behind the forum', () => {
    expect(
      routeForNotification(stored('ForumReplyOnYourTopic', { forumTopicId: 9, forumReplyId: 31 }))
    ).toEqual([{ name: 'Forum' }, { name: 'ForumTopic', params: { topicId: 9, newest: true } }]);
    expect(
      routeForNotification(stored('ForumContentHidden', { forumTopicId: 9, forumReplyId: 0 }))
    ).toEqual([{ name: 'Forum' }, { name: 'ForumTopic', params: { topicId: 9 } }]);
    for (const name of ['ForumReplyOnYourTopic', 'ForumContentHidden'] as const) {
      expect(routeForNotification(stored(name))).toEqual([{ name: 'Forum' }]);
    }
  });

  it('keeps a reviewed report on the notifications list: it names no outcome (FE-F2)', () => {
    expect(routeForNotification(stored('ContentReportResolved', { contentReportId: 14 }))).toEqual([
      { name: 'Notifications' },
    ]);
    expect(
      notificationPayload(stored('ContentReportResolved', { contentReportId: 14 })).contentReportId
    ).toBe(14);
  });

  it("opens a decision on the member's listing at the listing, behind My listings", () => {
    // 69 ("still available?", FE-A8) too: the owner panel's button confirms it.
    for (const name of [
      'AdoptionListingApproved',
      'AdoptionListingDeclined',
      'AdoptionListingExpiring',
    ] as const) {
      expect(routeForNotification(stored(name, { adoptionListingId: 12 }))).toEqual([
        { name: 'MyAdoptions', params: { tab: 'listings' } },
        { name: 'AdoptionListingDetail', params: { listingId: 12 } },
      ]);
      expect(routeForNotification(stored(name))).toEqual([
        { name: 'MyAdoptions', params: { tab: 'listings' } },
      ]);
    }
  });

  it("opens a request on the member's listing among the received ones", () => {
    // 68 (an accepted request still open 14 and 28 days later, FE-A8) too.
    for (const name of [
      'AdoptionRequestReceived',
      'AdoptionRequestWithdrawn',
      'AdoptionHandoverReminder',
    ] as const) {
      expect(
        routeForNotification(stored(name, { adoptionListingId: 12, adoptionRequestId: 70 }))
      ).toEqual([
        { name: 'MyAdoptions', params: { tab: 'received' } },
        { name: 'AdoptionRequestDetail', params: { requestId: 70 } },
      ]);
    }
  });

  it('opens requests waiting for an answer as the received ones for that listing (67)', () => {
    expect(routeForNotification(stored('AdoptionRequestStale', { adoptionListingId: 12 }))).toEqual(
      [{ name: 'MyAdoptions', params: { tab: 'received', listingId: 12 } }]
    );
    expect(routeForNotification(stored('AdoptionRequestStale'))).toEqual([
      { name: 'MyAdoptions', params: { tab: 'received' } },
    ]);
  });

  it("opens news about the member's own request among the sent ones", () => {
    for (const name of [
      'AdoptionRequestAccepted',
      'AdoptionRequestDeclined',
      'AdoptionListingClosed',
      'AdoptionCompleted',
      'AdoptionListingRemoved',
    ] as const) {
      expect(
        routeForNotification(stored(name, { adoptionListingId: 12, adoptionRequestId: 70 }))
      ).toEqual([
        { name: 'MyAdoptions', params: { tab: 'sent' } },
        { name: 'AdoptionRequestDetail', params: { requestId: 70 } },
      ]);
      expect(routeForNotification(stored(name))).toEqual([
        { name: 'MyAdoptions', params: { tab: 'sent' } },
      ]);
    }
  });

  it('opens a stay that changed or ends soon behind My adoptions → Fostering (72, 73)', () => {
    for (const name of ['FosterStayChanged', 'FosterEndingSoon'] as const) {
      expect(
        routeForNotification(stored(name, { adoptionListingId: 12, adoptionRequestId: 70 }))
      ).toEqual([
        { name: 'MyAdoptions', params: { tab: 'fostering' } },
        { name: 'AdoptionRequestDetail', params: { requestId: 70 } },
      ]);
      expect(routeForNotification(stored(name))).toEqual([
        { name: 'MyAdoptions', params: { tab: 'fostering' } },
      ]);
    }
  });

  it('never strands a notification, however little the payload says', () => {
    for (const name of names) {
      const route = routeForNotification(stored(name));
      expect(route.length).toBeGreaterThan(0);
    }
  });

  it('routes a type this build predates by whatever id it carries', () => {
    // A type added to the backend after release: unknown to the enum, still openable.
    expect(
      routeForPayload(pushNotificationPayload({ type: 'SomethingNew', bookingId: 3 }))
    ).toEqual([{ name: 'BookingDetails', params: { bookingId: 3 } }]);
  });
});

describe('the two transports agree', () => {
  it('routes a push exactly where the stored notification goes, for every type', () => {
    const ids = {
      bookingId: 3,
      conversationId: 4,
      serviceId: 8,
      reviewId: 5,
      certificateId: 2,
      petId: 6,
      petHealthRecordId: 9,
      adoptionListingId: 12,
      adoptionRequestId: 70,
    };
    for (const name of names) {
      expect(routeForPayload(pushNotificationPayload(pushed(name, ids)))).toEqual(
        routeForPayload(notificationPayload(stored(name, ids)))
      );
    }
  });

  it('reads the push ids the OS may deliver as strings', () => {
    const payload = pushNotificationPayload({ type: 'BookingConfirmed', bookingId: '3' });
    expect(payload.bookingId).toBe(3);
  });

  it('resolves the notification row from either transport, so a tap can mark it read', () => {
    expect(notificationPayload(stored('BookingConfirmed')).notificationId).toBe(7);
    expect(pushNotificationPayload(pushed('BookingConfirmed')).notificationId).toBe(7);
  });
});
