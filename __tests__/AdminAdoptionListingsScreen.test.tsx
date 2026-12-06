import React from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { describeBothLayouts, setPlatform } from './test-utils';
import { clearCache } from '../services/cache';
import { ApiError } from '../services/http';
import { listingFixture } from './adoptionFixtures';
import type { AdoptionListingDto } from '../services/adoption-listings';

/**
 * The admin queue of adoption listings (backend docs/community/adoption-frontend.md §6.3.7): the
 * pending queue, the Flagged view, Approve, and Decline with its forced takedown.
 */

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    isLoggedIn: true,
    isAdmin: true,
    isProviderProfile: false,
    currentUser: { id: 1 },
  }),
}));
jest.mock('../context/LocaleContext', () => {
  const { translate, tEnumLabel } = jest.requireActual('../i18n');
  const { pluralForm } = jest.requireActual('../i18n/plural');
  const value = {
    t: (key: string, params?: Record<string, unknown>) => translate('en', key, params),
    tPlural: (n: number, keys: Record<string, string>, params?: Record<string, unknown>) =>
      translate('en', keys[pluralForm('en', n)], { n, count: n, ...params }),
    tEnum: (name: string, v: number, fallback?: string) => tEnumLabel('en', name, v, fallback),
    language: 'en',
  };
  return { useLocale: () => value };
});
const mockShowError = jest.fn();
const mockShowSuccess = jest.fn();
jest.mock('../context/ToastContext', () => ({
  useToast: () => ({
    showError: mockShowError,
    showSuccess: mockShowSuccess,
    showToast: jest.fn(),
  }),
}));

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, canGoBack: () => true, goBack: jest.fn() }),
  useRoute: () => ({ name: 'AdminAdoptionListings', key: 'k', params: {} }),
  useFocusEffect: jest.fn(),
}));

const page = (items: AdoptionListingDto[]) => ({
  items,
  totalItems: items.length,
  totalPages: 1,
  currentPage: 1,
  itemsPerPage: 20,
  hasNextPage: false,
});
let mockPending: AdoptionListingDto[] = [];
let mockFlagged: AdoptionListingDto[] = [];
const mockQueries: any[] = [];
jest.mock('../services/adoption-listings', () => ({
  ...jest.requireActual('../services/adoption-listings'),
  getAdoptionListingsPage: async (q: any) => {
    mockQueries.push(q);
    return page(q.flagged ? mockFlagged : q.approvalStatus === 0 ? mockPending : []);
  },
  countAdoptionListings: async (q: any) =>
    q.flagged ? mockFlagged.length : q.approvalStatus === 0 ? mockPending.length : 0,
}));
const mockApprove = jest.fn(async (_id: number) => undefined);
const mockDecline = jest.fn(async (_id: number, _reason: string, _takeDown: boolean) => undefined);
jest.mock('../services/admin', () => ({
  ...jest.requireActual('../services/admin'),
  approveAdoptionListing: (id: number) => mockApprove(id),
  declineAdoptionListing: (id: number, reason: string, takeDown: boolean) =>
    mockDecline(id, reason, takeDown),
}));
jest.mock('../components/shared/PrivateImage', () => {
  const { Text } = require('react-native');
  return { __esModule: true, default: () => <Text>private-image</Text> };
});

import AdminAdoptionListingsScreen from '../screens/admin-adoption-listings-screen/containers/AdminAdoptionListingsScreen';

const pending = (over: Partial<AdoptionListingDto> = {}) =>
  listingFixture({
    approvalStatus: 0,
    acceptsRequests: false,
    openRequestCount: 0,
    moderationFlags: 1,
    ...over,
  });

beforeEach(() => {
  jest.clearAllMocks();
  clearCache();
  mockQueries.length = 0;
  mockPending = [pending(), pending({ id: 13, title: 'Luna traži dom', moderationFlags: 0 })];
  mockFlagged = [];
});

afterEach(() => setPlatform('web'));

const reasonOf = 'The description asks for a fee.';

describeBothLayouts('AdminAdoptionListingsScreen', ({ renderScreen }) => {
  it('asks for the pending queue, oldest first, with every listing and its flags', async () => {
    renderScreen(<AdminAdoptionListingsScreen />);

    expect(await screen.findByText('Mila traži dom')).toBeTruthy();
    expect(screen.getByText('Luna traži dom')).toBeTruthy();
    expect(screen.getAllByText('Sale terms').length).toBeGreaterThan(0);
    expect(mockQueries[0]).toMatchObject({ view: 2, approvalStatus: 0, order: 0 });
    // A listing in review is not public: its photo loads with the admin's token.
    expect(screen.getAllByText('private-image').length).toBeGreaterThan(0);
  });

  it('approves and drops the row', async () => {
    renderScreen(<AdminAdoptionListingsScreen />);
    await screen.findByText('Mila traži dom');

    await act(async () => {
      fireEvent.press(screen.getAllByText('Approve')[0]);
    });

    expect(mockApprove).toHaveBeenCalledWith(12);
    expect(mockShowSuccess).toHaveBeenCalledWith('Listing approved');
    await waitFor(() => expect(screen.queryByText('Mila traži dom')).toBeNull());
  });

  it('asks for a reason of 10 characters before declining, changes not a takedown', async () => {
    renderScreen(<AdminAdoptionListingsScreen />);
    await screen.findByText('Mila traži dom');

    fireEvent.press(screen.getAllByText('Decline')[0]);
    expect(screen.getByText('Decline this listing?')).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText('Reason'), 'Too short');
    fireEvent.press(screen.getAllByText('Decline').at(-1)!);
    expect(screen.getByText('Write at least 10 characters.')).toBeTruthy();
    expect(mockDecline).not.toHaveBeenCalled();

    fireEvent.changeText(screen.getByLabelText('Reason'), reasonOf);
    await act(async () => {
      fireEvent.press(screen.getAllByText('Decline').at(-1)!);
    });

    expect(mockDecline).toHaveBeenCalledWith(12, reasonOf, false);
    expect(mockShowSuccess).toHaveBeenCalledWith('Listing declined');
  });

  it('forces a takedown on a listing with open requests', async () => {
    mockPending = [pending({ openRequestCount: 1 })];
    renderScreen(<AdminAdoptionListingsScreen />);
    await screen.findByText('Mila traži dom');

    fireEvent.press(screen.getByText('Decline'));

    const box = screen.getByLabelText('Take down: close the listing and its open requests');
    expect(box.props.accessibilityState).toMatchObject({ checked: true, disabled: true });
    expect(screen.getByText(/closes for good/)).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText('Reason'), reasonOf);
    await act(async () => {
      fireEvent.press(screen.getByText('Take down'));
    });
    expect(mockDecline).toHaveBeenCalledWith(12, reasonOf, true);
  });

  it('keeps the dialog open, takedown forced, when a request arrived meanwhile', async () => {
    mockDecline.mockRejectedValueOnce(
      Object.assign(new ApiError('This listing has open requests.', 400), {
        hasCode: (c: string) => c === 'Error_AdoptionListingHasOpenRequests',
      })
    );
    renderScreen(<AdminAdoptionListingsScreen />);
    await screen.findByText('Mila traži dom');

    fireEvent.press(screen.getAllByText('Decline')[0]);
    fireEvent.changeText(screen.getByLabelText('Reason'), reasonOf);
    await act(async () => {
      fireEvent.press(screen.getAllByText('Decline').at(-1)!);
    });

    expect(mockShowError).toHaveBeenCalledWith('This listing has open requests.');
    expect(screen.getByText('Decline this listing?')).toBeTruthy();
    expect(
      screen.getByLabelText('Take down: close the listing and its open requests').props
        .accessibilityState
    ).toMatchObject({ checked: true, disabled: true });
  });

  it('shows every open flagged listing, whatever its approval, under Flagged only', async () => {
    mockFlagged = [listingFixture({ id: 20, title: 'Rex', moderationFlags: 16 })];
    renderScreen(<AdminAdoptionListingsScreen />);
    await screen.findByText('Mila traži dom');

    fireEvent.press(screen.getByText('Flagged only'));

    expect(await screen.findByText('Rex')).toBeTruthy();
    expect(screen.getAllByText('Not microchipped').length).toBeGreaterThan(0);
    expect(mockQueries.at(-1)).toMatchObject({ view: 2, flagged: true, isOpen: true, order: 0 });
    expect(mockQueries.at(-1).approvalStatus).toBeUndefined();
    // Approved: Decline only.
    expect(screen.queryByText('Approve')).toBeNull();
  });

  it('opens the listing page with the row as a head start', async () => {
    renderScreen(<AdminAdoptionListingsScreen />);
    await screen.findByText('Mila traži dom');

    fireEvent.press(screen.getAllByText(/^Open( listing)?$/)[0]);

    expect(mockNavigate).toHaveBeenCalledWith(
      'AdoptionListingDetail',
      expect.objectContaining({ listingId: 12 })
    );
  });

  it('says when nothing waits', async () => {
    mockPending = [];
    renderScreen(<AdminAdoptionListingsScreen />);

    expect(await screen.findByText('No listings are waiting for review.')).toBeTruthy();
  });
});
