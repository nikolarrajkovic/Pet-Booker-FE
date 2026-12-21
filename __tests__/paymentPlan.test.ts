import { paymentChoice, wayFor } from '../screens/review-booking-screen/paymentPlan';

/** How each booking in a checkout is paid (the owner's decision, 2026-12-21). */
const takes = (name: string, acceptedPayments?: number) => ({
  name,
  details: { acceptedPayments },
});

describe('each booking pays its own service’s way', () => {
  it('follows the choice where the service takes it, else its own way', () => {
    expect(wayFor(takes('Walk', 3), 'cash')).toBe('cash');
    expect(wayFor(takes('Taxi', 1), 'cash')).toBe('online');
    expect(wayFor(takes('Groom', 2), 'online')).toBe('cash');
    // A service that declares nothing takes both.
    expect(wayFor(takes('Old'), 'cash')).toBe('cash');
  });

  it('looks as before for one service, or services that all take the same', () => {
    expect(paymentChoice([takes('Walk', 3)])).toEqual({ card: true, cash: true, fixed: [] });
    expect(paymentChoice([takes('Taxi', 1)])).toEqual({ card: true, cash: false, fixed: [] });
    expect(paymentChoice([takes('Taxi', 1), takes('Walk', 1)])).toEqual({
      card: true,
      cash: false,
      fixed: [],
    });
  });

  it('offers a choice when one service takes both, and names the fixed ones', () => {
    expect(paymentChoice([takes('Walk', 3), takes('Taxi', 1)])).toEqual({
      card: true,
      cash: true,
      fixed: [{ name: 'Taxi', way: 'online' }],
    });
  });

  it('offers nothing to choose when each service has a different single way', () => {
    expect(paymentChoice([takes('Taxi', 1), takes('Groom', 2)])).toEqual({
      card: false,
      cash: false,
      fixed: [
        { name: 'Taxi', way: 'online' },
        { name: 'Groom', way: 'cash' },
      ],
    });
  });
});
