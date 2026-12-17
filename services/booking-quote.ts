import { apiJson } from './http';
import type { BookingAdditionalServiceReadDto, BookingDto, CreateBookingInput } from './bookings';
import { bookingCreateBody } from './bookings';

/**
 * What a prospective booking would cost, straight from the server.
 *
 * This replaces the client-side price estimate the booking flow used to compute. That estimate
 * had to (a) geocode the service address, (b) measure a route, and (c) reimplement the
 * surcharge formula — and it drifted from the real charge, because Google Directions was only
 * reachable from the web bundle, so native silently priced on straight-line distance instead.
 * The distance decides the price, so the server owns both the measuring and the maths now.
 */
export type BookingQuote = {
  serviceId: number;
  pricingOptionId?: number | null;
  /** Echoed back: a pricing option derives `bookingTo` server-side, so trust these. */
  bookingFrom: string;
  bookingTo: string;
  basePrice: number;
  discountAmount: number;
  /**
   * The measured road distance of each journey, in km — what the per-distance extras below
   * were priced on. Null means that leg couldn't be measured (no address, or no resolvable
   * coordinates), which is why such an extra shows only its base fee.
   */
  pickupDistanceKm?: number | null;
  leaveOverDistanceKm?: number | null;
  /** One line per selected extra, each explaining its own charge. */
  additionalServices: BookingAdditionalServiceReadDto[];
  addOnsTotal: number;
  totalPrice: number;
  depositAmount: number;
  priceCurrency: string;
};

/**
 * Prices a booking without creating it. Takes the same body as `createBooking`, so the flow can
 * quote the exact payload it is about to submit.
 *
 * Deliberately permissive on the server side: an extra the service doesn't offer is skipped
 * rather than rejected, and schedule/capacity rules don't run — the user is still choosing.
 * Submitting the booking is what enforces those, so a successful quote is not a promise that
 * the create will succeed; it only promises the *price* will match.
 */
export function getBookingQuote(booking: BookingDto): Promise<BookingQuote> {
  return apiJson<BookingQuote>('/api/bookings/quote', {
    method: 'POST',
    body: booking,
    fallback: 'Failed to price this booking.',
    context: 'getBookingQuote',
  });
}

/**
 * What prices a booking the same as another: everything it is created with but its day. A
 * promotion is judged at the moment of booking, not on the booking's date, and the units (hours,
 * days, nights) follow the length and the time of day, so two appointments that differ only by
 * date cost the same. The note and the totals sent are not read by the server's pricing.
 */
function priceShape(body: ReturnType<typeof bookingCreateBody>): string {
  const time = (iso?: string | null) => (iso ?? '').slice(11);
  const length =
    body.bookingFrom && body.bookingTo
      ? Date.parse(body.bookingTo.slice(0, 19)) - Date.parse(body.bookingFrom.slice(0, 19))
      : null;
  return JSON.stringify({
    ...body,
    bookingFrom: time(body.bookingFrom),
    bookingTo: length,
    totalPrice: null,
    note: null,
  });
}

/**
 * What the server would charge for these bookings now, all together: each is quoted with the body
 * it will be created with. The Review screen asks this before Confirm (requote.ts). A quote is a
 * POST, so it counts toward the account's write limit (120 a minute): appointments priced alike
 * share one quote, so a month of weekly walks asks once, not sixty times.
 */
export async function quoteTotal(inputs: CreateBookingInput[]): Promise<number> {
  const shapes = new Map<string, { body: ReturnType<typeof bookingCreateBody>; count: number }>();
  for (const input of inputs) {
    const body = bookingCreateBody(input);
    const key = priceShape(body);
    const seen = shapes.get(key);
    if (seen) seen.count += 1;
    else shapes.set(key, { body, count: 1 });
  }
  const quoted = await Promise.all(
    [...shapes.values()].map(async ({ body, count }) => {
      const quote = await getBookingQuote(body as unknown as BookingDto);
      return quote.totalPrice * count;
    })
  );
  return quoted.reduce((sum, total) => sum + total, 0);
}
