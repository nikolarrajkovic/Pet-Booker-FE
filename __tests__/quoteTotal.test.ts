/**
 * The re-quote at Confirm (quoteTotal in services/booking-quote.ts) asks the server what each
 * appointment costs now. A quote is a POST and counts toward the account's write limit (120 a
 * minute), so appointments that differ only by date share one quote.
 */
import type { CreateBookingInput } from '../services/bookings';

const mockApiJson = jest.fn();
jest.mock('../services/http', () => ({
  ...jest.requireActual('../services/http'),
  apiJson: (...args: unknown[]) => mockApiJson(...args),
}));

import { quoteTotal } from '../services/booking-quote';

const walk = (day: number, extra: Partial<CreateBookingInput> = {}): CreateBookingInput =>
  ({
    userId: 1,
    serviceProviderId: 3,
    serviceId: 7,
    petId: 11,
    paymentMethodId: 99,
    bookingFrom: `2027-01-${String(day).padStart(2, '0')}T10:00:00`,
    bookingTo: `2027-01-${String(day).padStart(2, '0')}T11:00:00`,
    basePrice: 900,
    totalPrice: 900,
    additionalServiceIds: [],
    ...extra,
  }) as CreateBookingInput;

beforeEach(() => {
  mockApiJson.mockReset();
  mockApiJson.mockImplementation(async (_path: string, init: { body: { petId: number } }) => ({
    totalPrice: init.body.petId === 12 ? 1100 : 1000,
  }));
});

it('quotes appointments that differ only by date once, and counts each', async () => {
  const month = [1, 4, 8, 11, 15, 18, 22, 25, 29].map((d) => walk(d, { note: `day ${d}` }));
  expect(await quoteTotal(month)).toBe(9000);
  expect(mockApiJson).toHaveBeenCalledTimes(1);
  expect(mockApiJson.mock.calls[0][0]).toBe('/api/bookings/quote');
});

it('quotes separately what may cost differently', async () => {
  const total = await quoteTotal([
    walk(1),
    walk(4, { petId: 12 }),
    walk(8, { bookingFrom: '2027-01-08T20:00:00', bookingTo: '2027-01-08T21:00:00' }),
    walk(11, { bookingTo: '2027-01-11T12:00:00' }),
    walk(15, { additionalServiceIds: [5] }),
  ]);
  expect(mockApiJson).toHaveBeenCalledTimes(5);
  expect(total).toBe(1000 + 1100 + 1000 + 1000 + 1000);
});
