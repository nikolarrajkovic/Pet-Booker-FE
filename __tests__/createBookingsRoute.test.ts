/**
 * A checkout with links goes to `POST /api/bookings/checkout`; one without stays on
 * `POST /api/bookings/batch`, so a checkout with nothing linked keeps working against a server that
 * doesn't have the new route yet (linked bookings, 2026-12-21).
 */
const mockApiJson = jest.fn(async (_path: string, _opts: { body?: unknown }) => [] as unknown[]);
jest.mock('../services/http', () => ({
  ...jest.requireActual('../services/http'),
  apiJson: (path: string, opts: { body?: unknown }) => mockApiJson(path, opts),
}));

import { createBookings } from '../services/bookings';

const input = (serviceId: number) => ({
  userId: 1,
  serviceProviderId: 3,
  serviceId,
  petId: 11,
  paymentMethodId: 99,
  bookingFrom: '2026-12-28T09:00:00',
  bookingTo: '2026-12-28T10:00:00',
});

describe('createBookings', () => {
  beforeEach(() => mockApiJson.mockClear());

  it('sends a checkout with nothing linked to the batch route, as an array', async () => {
    await createBookings([input(7), input(8)] as never);
    const [path, opts] = mockApiJson.mock.calls[0];
    expect(path).toBe('/api/bookings/batch');
    expect(Array.isArray(opts.body)).toBe(true);
  });

  it('sends a checkout with links to the checkout route, with the links beside the bookings', async () => {
    await createBookings([input(7), input(8)] as never, [{ booking: 1, dependsOn: 0 }]);
    const [path, opts] = mockApiJson.mock.calls[0];
    expect(path).toBe('/api/bookings/checkout');
    const body = opts.body as { bookings: unknown[]; links: unknown[] };
    expect(body.bookings).toHaveLength(2);
    expect(body.links).toEqual([{ booking: 1, dependsOn: 0 }]);
  });
});
