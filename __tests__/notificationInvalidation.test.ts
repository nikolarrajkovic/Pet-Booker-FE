import { resourcesForNotification } from '../services/notification-invalidation';
import { NotificationType } from '../services/app-notifications';

/**
 * What a notification refreshes when it arrives live. A stored notification carries its type as a
 * number and a device push as the enum's name; both must refresh the same screens.
 */
describe('resourcesForNotification', () => {
  it('refreshes the health screens when a health item comes due, from either transport', () => {
    for (const type of [NotificationType.HealthRecordDueSoon, 'HealthRecordDueSoon']) {
      expect(resourcesForNotification({ type })).toEqual(
        expect.arrayContaining(['pet-health-records'])
      );
      expect(resourcesForNotification({ type })).not.toContain('bookings');
    }
  });

  it('keeps an unknown type to the inbox alone', () => {
    expect(resourcesForNotification({ type: 'SomethingNew' })).not.toContain('pet-health-records');
    expect(resourcesForNotification({ type: 'SomethingNew' })).not.toContain('bookings');
  });
});
