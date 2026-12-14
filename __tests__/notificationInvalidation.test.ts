import { resourcesForNotification } from '../services/notification-invalidation';
import { NotificationType } from '../services/app-notifications';

/**
 * What a notification refreshes when it arrives live. A stored notification carries its type as a
 * number and a device push as the enum's name; both must refresh the same screens.
 */
describe('resourcesForNotification', () => {
  it('refreshes the forum when a reply arrives or a post is hidden, from either transport', () => {
    for (const type of [
      NotificationType.ForumReplyOnYourTopic,
      'ForumReplyOnYourTopic',
      NotificationType.ForumContentHidden,
      'ForumContentHidden',
    ]) {
      expect(resourcesForNotification({ type })).toEqual(
        expect.arrayContaining(['forum-topics', 'forum-replies'])
      );
      expect(resourcesForNotification({ type })).not.toContain('bookings');
    }
  });

  it("refreshes the member's reports when a moderator reviewed one, from either transport", () => {
    for (const type of [NotificationType.ContentReportResolved, 'ContentReportResolved']) {
      expect(resourcesForNotification({ type })).toEqual(
        expect.arrayContaining(['content-reports'])
      );
      expect(resourcesForNotification({ type })).not.toContain('forum-topics');
    }
  });

  it('refreshes the health screens when a health item comes due, from either transport', () => {
    for (const type of [NotificationType.HealthRecordDueSoon, 'HealthRecordDueSoon']) {
      expect(resourcesForNotification({ type })).toEqual(
        expect.arrayContaining(['pet-health-records'])
      );
      expect(resourcesForNotification({ type })).not.toContain('bookings');
    }
  });

  it('refreshes the adoption screens, from either transport', () => {
    const cases: [keyof typeof NotificationType, string[]][] = [
      ['AdoptionListingApproved', ['adoption-listings']],
      ['AdoptionListingDeclined', ['adoption-listings']],
      ['AdoptionRequestReceived', ['adoption-requests']],
      ['AdoptionRequestWithdrawn', ['adoption-requests']],
      ['AdoptionRequestAccepted', ['adoption-requests']],
      ['AdoptionRequestDeclined', ['adoption-requests']],
      ['AdoptionListingClosed', ['adoption-requests', 'adoption-listings']],
      ['AdoptionCompleted', ['adoption-requests', 'adoption-listings']],
      ['AdoptionListingRemoved', ['adoption-requests', 'adoption-listings']],
      ['AdoptionRequestStale', ['adoption-requests']],
      ['AdoptionHandoverReminder', ['adoption-requests']],
      ['AdoptionListingExpiring', ['adoption-listings']],
      ['FosterStayChanged', ['adoption-requests', 'adoption-listings']],
      ['FosterEndingSoon', ['adoption-requests', 'adoption-listings']],
    ];
    for (const [name, resources] of cases) {
      for (const type of [NotificationType[name], name]) {
        expect(resourcesForNotification({ type })).toEqual(expect.arrayContaining(resources));
        expect(resourcesForNotification({ type })).not.toContain('bookings');
      }
    }
  });

  it('refreshes the adoption queue with the admin digest', () => {
    for (const type of ['AdminPendingQueue', 'AdminQueueCleared']) {
      expect(resourcesForNotification({ type })).toEqual(
        expect.arrayContaining(['service-providers', 'reviews', 'adoption-listings'])
      );
    }
  });

  it('keeps an unknown type to the inbox alone', () => {
    expect(resourcesForNotification({ type: 'SomethingNew' })).not.toContain('pet-health-records');
    expect(resourcesForNotification({ type: 'SomethingNew' })).not.toContain('bookings');
  });
});
