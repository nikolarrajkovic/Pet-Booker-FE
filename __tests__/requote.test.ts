/**
 * Confirm on the Review screen prices the bookings again (screens/review-booking-screen/requote.ts):
 * the shown total came from the form's quote, which could be minutes old, while the server books at
 * its own price at that moment (backend review 2026-12-16, T16).
 */
import { requoteStep } from '../screens/review-booking-screen/requote';

describe('requoteStep', () => {
  it('books when the price is what was shown', () => {
    expect(requoteStep(2400, 2400, null)).toEqual({ kind: 'proceed' });
    expect(requoteStep(24.5, 24.501, null)).toEqual({ kind: 'proceed' });
  });

  it('stops and shows a price that changed', () => {
    expect(requoteStep(2400, 2700, null)).toEqual({ kind: 'changed', total: 2700 });
    expect(requoteStep(2400, 2100, null)).toEqual({ kind: 'changed', total: 2100 });
  });

  it('books on the next Confirm at the price shown, and stops again if it moved once more', () => {
    expect(requoteStep(2400, 2700, 2700)).toEqual({ kind: 'proceed' });
    expect(requoteStep(2400, 2900, 2700)).toEqual({ kind: 'changed', total: 2900 });
  });
});
