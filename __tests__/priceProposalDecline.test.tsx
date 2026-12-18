import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

/**
 * T23: declining a higher price cancels the customer's request, and it used to do so in one tap.
 * It asks first now; accepting the price (which confirms the booking) still doesn't.
 */

const mockGetBooking = jest.fn();
const mockDeclinePrice = jest.fn();
const mockAcceptPrice = jest.fn();
jest.mock('../services/bookings', () => {
  const actual = jest.requireActual('../services/bookings');
  return {
    ...actual,
    getBooking: (...args: unknown[]) => mockGetBooking(...args),
    getBookingHistory: async () => [],
    declinePriceChange: (...args: unknown[]) => mockDeclinePrice(...args),
    acceptPriceChange: (...args: unknown[]) => mockAcceptPrice(...args),
  };
});

// Their own fetches and maps are not what this is about.
jest.mock('../screens/booking-details-screen/components/BookingPaymentPanel', () => () => null);
jest.mock('../components/shared/LocationCard', () => () => null);

jest.mock('../context/AuthContext', () => {
  const value = { currentUser: { id: 9 }, isAdmin: false };
  return { useAuth: () => value };
});

const mockShowSuccess = jest.fn();
jest.mock('../context/ToastContext', () => ({
  useToast: () => ({ showError: jest.fn(), showSuccess: mockShowSuccess, showInfo: jest.fn() }),
}));

const mockShowAlert = jest.fn();
jest.mock('../services/alert', () => ({
  showAlert: (...args: unknown[]) => mockShowAlert(...args),
}));

jest.mock('../context/LocaleContext', () => {
  const value = {
    t: (key: string) => key,
    tPlural: (n: number, keys: { many: string }) => `${keys.many}:${n}`,
    tEnum: (_type: string, value: unknown) => String(value),
    language: 'en',
  };
  return { useLocale: () => value };
});

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn(), canGoBack: () => true, goBack: jest.fn() }),
  useRoute: () => ({ name: 'BookingDetails', key: 'k', params: { bookingId: 101 } }),
  useFocusEffect: jest.fn(),
}));

import BookingDetailsScreen from '../screens/booking-details-screen/containers/BookingDetailsScreen';
import { withProviders } from './test-utils';
import { BookingState, BookingStatusType } from '../services/bookings';

const booking = {
  id: 101,
  userId: 9,
  serviceProviderId: 77,
  serviceId: 5,
  petId: 3,
  state: BookingState.Upcoming,
  currentStatus: BookingStatusType.ServiceRequestedByUser,
  bookingFrom: '2030-08-20T10:00:00+00:00',
  bookingTo: '2030-08-20T11:00:00+00:00',
  basePrice: 1000,
  discountAmount: 0,
  totalPrice: 1000,
  priceCurrency: 'RSD',
  paymentType: 1,
  additionalServices: [],
  priceProposal: {
    basePrice: 1500,
    discountAmount: 0,
    totalPrice: 1500,
    depositAmount: 0,
    proposedAt: '2030-08-01T10:00:00+00:00',
  },
  user: { id: 9, userName: 'ana', photos: [] },
  pet: { id: 3, name: 'Rex', photos: [] },
  service: { id: 5, name: 'Morning walk', photos: [] },
  serviceProvider: { id: 77, name: 'Walkers Ltd', photos: [] },
};

describe('BookingDetails — a higher price waiting for the customer', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetBooking.mockResolvedValue(booking);
    mockDeclinePrice.mockResolvedValue({ ...booking, priceProposal: null });
  });

  it('asks before Decline withdraws the request', async () => {
    render(withProviders(<BookingDetailsScreen />));
    fireEvent.press(await screen.findByText('bookingDetails.declinePrice'));

    expect(mockShowAlert).toHaveBeenCalledWith(
      'bookingDetails.declinePriceTitle',
      'bookingDetails.declinePriceMessage',
      expect.any(Array)
    );
    expect(mockDeclinePrice).not.toHaveBeenCalled();

    const buttons = mockShowAlert.mock.calls.at(-1)![2] as {
      text: string;
      style?: string;
      onPress?: () => unknown;
    }[];
    expect(buttons.find((b) => b.style === 'cancel')?.text).toBe('common.no');
    await act(async () => {
      await buttons.find((b) => b.style === 'destructive')!.onPress?.();
    });
    await waitFor(() => expect(mockDeclinePrice).toHaveBeenCalledWith(101));
    expect(mockShowSuccess).toHaveBeenCalledWith('bookingDetails.priceDeclined');
  });

  it('accepts the price without a second question', async () => {
    mockAcceptPrice.mockResolvedValue({ ...booking, priceProposal: null });
    render(withProviders(<BookingDetailsScreen />));
    fireEvent.press(await screen.findByText('bookingDetails.acceptPrice'));
    await waitFor(() => expect(mockAcceptPrice).toHaveBeenCalledWith(101));
    expect(mockShowAlert).not.toHaveBeenCalled();
  });
});
