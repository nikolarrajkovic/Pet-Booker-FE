/** What Confirm does once the server has priced the bookings again. */
export type RequoteStep = { kind: 'proceed' } | { kind: 'changed'; total: number };

const same = (a: number, b: number) => Math.abs(a - b) < 0.005;

/**
 * The Review screen showed the price the booking form was quoted, which could be minutes old (a
 * promotion ended, the partner changed a price), while the server charges its own price at the
 * moment of booking: the customer could confirm one amount and be charged another (backend review
 * 2026-12-16, T16). Confirm prices the bookings again first. The same total goes ahead; a
 * different one is shown, and goes ahead on the next Confirm if it is still that amount.
 */
export function requoteStep(
  shownTotal: number,
  quotedTotal: number,
  acknowledgedTotal: number | null
): RequoteStep {
  if (same(quotedTotal, shownTotal)) return { kind: 'proceed' };
  if (acknowledgedTotal != null && same(quotedTotal, acknowledgedTotal)) return { kind: 'proceed' };
  return { kind: 'changed', total: quotedTotal };
}
