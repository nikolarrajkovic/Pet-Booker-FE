import React from 'react';
import { Text } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { withProviders } from './test-utils';

/**
 * Booking several different services in one checkout (feedback 2026-10-21): the booking form sets
 * appointments aside in the cart, and Review sends every service's appointments in one
 * all-or-nothing batch, each with its own provider and the customer's note.
 */

const mockCreateBookings = jest.fn(
  async (_inputs: unknown[], _links?: unknown[]) => [] as unknown[]
);
jest.mock('../services/bookings', () => ({
  ...jest.requireActual('../services/bookings'),
  createBookings: (inputs: unknown[], links?: unknown[]) => mockCreateBookings(inputs, links),
}));

// Confirm prices the bookings again first (requote.ts): by default at the totals shown.
const mockQuoteTotal = jest.fn(async (inputs: { totalPrice?: number }[]) =>
  inputs.reduce((sum, i) => sum + (i.totalPrice ?? 0), 0)
);
jest.mock('../services/booking-quote', () => ({
  ...jest.requireActual('../services/booking-quote'),
  quoteTotal: (inputs: { totalPrice?: number }[]) => mockQuoteTotal(inputs),
}));

const mockAlert = jest.fn();
jest.mock('../services/alert', () => ({ showAlert: (...args: unknown[]) => mockAlert(...args) }));

jest.mock('../services/payment-methods', () => ({
  ensurePaymentMethodId: jest.fn(async () => 99),
}));

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({ currentUser: { id: 1 }, isPartner: false, isAdmin: false }),
}));

jest.mock('../context/ToastContext', () => ({
  useToast: () => ({ showError: jest.fn(), showSuccess: jest.fn(), showInfo: jest.fn() }),
}));

jest.mock('../context/LocaleContext', () => {
  const { translate } = jest.requireActual('../i18n');
  const value = {
    t: (key: string, params?: Record<string, unknown>) => translate('en', key, params),
    tEnum: (_n: string, v: unknown) => String(v),
    tPlural: (n: number) => String(n),
    language: 'en',
  };
  return { useLocale: () => value };
});

const walk = { id: 7, name: 'City Walk', serviceProviderId: 3, currency: 'RSD', photos: [] };
const groom = { id: 8, name: 'Full Groom', serviceProviderId: 5, currency: 'RSD', photos: [] };
const appointment = (
  id: number,
  service: { id: number; name: string },
  price: number,
  note?: string
) => ({
  id,
  pet: { id: 11, name: 'Rex', image: '' },
  service: { id: service.id, name: service.name, price },
  bookingFrom: '2026-11-02T10:00:00+00:00',
  bookingTo: '2026-11-02T11:00:00+00:00',
  total: price,
  addons: [],
  addonIds: [],
  note,
});

const mockNavigate = jest.fn();
const mockReset = jest.fn();
let mockParams: unknown = {};
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({
    navigate: mockNavigate,
    reset: mockReset,
    canGoBack: () => true,
    goBack: jest.fn(),
  }),
  useRoute: () => ({ name: 'ReviewBooking', key: 'k', params: mockParams }),
}));

import { BookingCartProvider, useBookingCart } from '../context/BookingCartContext';
import ReviewBookingScreen from '../screens/review-booking-screen/containers/ReviewBookingScreen';
import { PaymentType } from '../services/bookings';

afterEach(() => {
  jest.clearAllMocks();
});

describe('the booking cart', () => {
  it('keeps each service once, adding appointments to one already in it', () => {
    let cart: ReturnType<typeof useBookingCart> | null = null;
    const Probe = () => {
      cart = useBookingCart();
      return <Text>{cart.count}</Text>;
    };
    render(
      <BookingCartProvider>
        <Probe />
      </BookingCartProvider>
    );

    act(() => cart!.add(walk as any, [appointment(1, walk, 900) as any]));
    act(() => cart!.add(groom as any, [appointment(2, groom, 3000) as any]));
    act(() => cart!.add(walk as any, [appointment(3, walk, 900) as any]));

    expect(cart!.sections.map((s) => s.service.id)).toEqual([7, 8]);
    expect(cart!.count).toBe(3);
    // The form's own service joins the cart's section rather than repeating it.
    expect(
      cart!.withSection(groom as any, [appointment(4, groom, 3000) as any])[1].appointments
    ).toHaveLength(2);

    act(() => cart!.removeService(7));
    expect(cart!.count).toBe(1);
  });
});

describe('Review with several services', () => {
  beforeEach(() => {
    mockParams = {
      sections: [
        { service: walk, appointments: [appointment(1, walk, 900, 'Pulls on the lead.')] },
        { service: groom, appointments: [appointment(2, groom, 3000)] },
      ],
    };
  });

  it('shows each service and a grand total', async () => {
    render(withProviders(<ReviewBookingScreen />));
    await waitFor(() => expect(screen.getAllByText('City Walk').length).toBeGreaterThan(0));
    expect(screen.getAllByText('Full Groom').length).toBeGreaterThan(0);
    expect(screen.getByText('Total for 2 appointments')).toBeTruthy();
    expect(screen.getByText('Note: Pulls on the lead.')).toBeTruthy();
  });

  it('books every service in one batch, each with its own provider and note', async () => {
    render(withProviders(<ReviewBookingScreen />));
    fireEvent.press(await screen.findByText('Confirm Booking'));
    await waitFor(() => expect(mockCreateBookings).toHaveBeenCalledTimes(1));

    const sent = mockCreateBookings.mock.calls[0][0] as {
      serviceId: number;
      serviceProviderId: number;
      note?: string;
    }[];
    expect(sent.map((b) => [b.serviceId, b.serviceProviderId])).toEqual([
      [7, 3],
      [8, 5],
    ]);
    expect(sent[0].note).toBe('Pulls on the lead.');
    // T23: "Request sent!" replaces the checkout, so Back from it can't return to a live checkout
    // and book again; it was pushed on top of the form and the review.
    expect(mockNavigate).not.toHaveBeenCalledWith('BookingConfirmed', expect.anything());
    expect(mockReset).toHaveBeenCalledWith({
      index: 1,
      routes: [
        { name: 'MainTabs', state: { routes: [{ name: 'Home' }] } },
        { name: 'BookingConfirmed', params: { serviceName: '2 services' } },
      ],
    });
  });

  // Backend review 2026-12-16, T16: the shown total was the form's quote, possibly minutes old.
  it('stops at a price that changed since, and books at it on the next Confirm', async () => {
    mockCreateBookings.mockClear();
    mockAlert.mockClear();
    mockQuoteTotal.mockImplementation(async () => 4200);
    render(withProviders(<ReviewBookingScreen />));

    fireEvent.press(await screen.findByText('Confirm Booking'));
    await waitFor(() => expect(mockAlert).toHaveBeenCalledTimes(1));
    expect(mockAlert.mock.calls[0][0]).toBe('The price has changed');
    expect(mockCreateBookings).not.toHaveBeenCalled();
    expect(await screen.findByText(/The total is now/)).toBeTruthy();

    fireEvent.press(screen.getByText('Confirm Booking'));
    await waitFor(() => expect(mockCreateBookings).toHaveBeenCalledTimes(1));
    mockQuoteTotal.mockImplementation(async (inputs: { totalPrice?: number }[]) =>
      inputs.reduce((sum, i) => sum + (i.totalPrice ?? 0), 0)
    );
  });
});

// Each service says which ways of paying it takes (app review 2026-11-13, finding 22), and one
// checkout can hold services from different partners. The checkout offered only the ways EVERY
// service takes, so a card-only taxi with a cash-only groomer offered nothing, sent Card for both,
// and the server refused the whole batch. Each booking now pays its own service's way (the
// owner's decision, 2026-12-21).
describe('Review with services that take different ways of paying', () => {
  const ways = (service: object, acceptedPayments: number) => ({
    ...service,
    details: { acceptedPayments },
  });
  const sentWays = () =>
    (mockCreateBookings.mock.calls.at(-1)![0] as { serviceId: number; paymentType: number }[]).map(
      (b) => [b.serviceId, b.paymentType]
    );

  beforeEach(() => mockCreateBookings.mockClear());

  it('books a card-only service by card and a cash-only one in cash', async () => {
    mockParams = {
      sections: [
        { service: ways(walk, 1), appointments: [appointment(1, walk, 900)] },
        { service: ways(groom, 2), appointments: [appointment(2, groom, 3000)] },
      ],
    };
    render(withProviders(<ReviewBookingScreen />));
    // Nothing to choose: each says how it is paid.
    expect(await screen.findByText('City Walk: paid by card in the app')).toBeTruthy();
    expect(screen.getByText('Full Groom: paid in cash at the service')).toBeTruthy();

    fireEvent.press(screen.getByText('Confirm Booking'));
    await waitFor(() => expect(mockCreateBookings).toHaveBeenCalledTimes(1));
    expect(sentWays()).toEqual([
      [7, PaymentType.Card],
      [8, PaymentType.Cash],
    ]);
  });

  it("applies the customer's choice to a service that takes both, and keeps a fixed one", async () => {
    mockParams = {
      sections: [
        { service: ways(walk, 3), appointments: [appointment(1, walk, 900)] },
        { service: ways(groom, 1), appointments: [appointment(2, groom, 3000)] },
      ],
    };
    render(withProviders(<ReviewBookingScreen />));
    expect(await screen.findByText('Full Groom: paid by card in the app')).toBeTruthy();

    fireEvent.press(screen.getByText('Pay with Cash'));
    fireEvent.press(screen.getByText('Confirm Booking'));
    await waitFor(() => expect(mockCreateBookings).toHaveBeenCalledTimes(1));
    expect(sentWays()).toEqual([
      [7, PaymentType.Cash],
      [8, PaymentType.Card],
    ]);
  });
});

// Linked bookings (the owner's decision, 2026-12-21): a later service can go ahead only with an
// earlier appointment. Nothing ticked sends no links, so every booking stands on its own.
describe('Review with a service that goes ahead only with another', () => {
  beforeEach(() => {
    mockCreateBookings.mockClear();
    mockParams = {
      sections: [
        { service: walk, appointments: [appointment(1, walk, 900)] },
        { service: groom, appointments: [appointment(2, groom, 3000)] },
      ],
    };
  });

  it('sends no links when nothing is ticked', async () => {
    render(withProviders(<ReviewBookingScreen />));
    fireEvent.press(await screen.findByText('Confirm Booking'));
    await waitFor(() => expect(mockCreateBookings).toHaveBeenCalledTimes(1));
    expect(mockCreateBookings.mock.calls[0][1]).toEqual([]);
  });

  it('ties the second service to the first when its box is ticked', async () => {
    render(withProviders(<ReviewBookingScreen />));
    // Offered under the second service only: the first has nothing above it.
    expect(await screen.findByText('Go ahead only with')).toBeTruthy();
    const boxes = screen.getAllByRole('checkbox');
    expect(boxes).toHaveLength(1);

    fireEvent.press(boxes[0]);
    fireEvent.press(screen.getByText('Confirm Booking'));
    await waitFor(() => expect(mockCreateBookings).toHaveBeenCalledTimes(1));
    expect(mockCreateBookings.mock.calls[0][1]).toEqual([{ booking: 1, dependsOn: 0 }]);
  });
});
