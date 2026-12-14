import React from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { describeBothLayouts, setPlatform } from './test-utils';
import { clearCache } from '../services/cache';
import { ApiError } from '../services/http';
import { listingFixture, requestFixture } from './adoptionFixtures';
import type { AdoptionListingDto } from '../services/adoption-listings';
import { AdoptionRequestStatus, type AdoptionRequestDto } from '../services/adoption-requests';

/**
 * My adoptions (backend docs/community/adoption-frontend.md §6.3.5): the three tabs and their
 * counts, what each asks the server, the cards, and answering a request from its card.
 */

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    isLoggedIn: true,
    isProviderProfile: false,
    isAdmin: false,
    currentUser: { id: 3 },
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
const mockSetParams = jest.fn();
let mockParams: Record<string, unknown> = {};
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({
    navigate: mockNavigate,
    setParams: mockSetParams,
    replace: jest.fn(),
    canGoBack: () => true,
    goBack: jest.fn(),
    popTo: jest.fn(),
  }),
  useRoute: () => ({ key: 'k', name: 'MyAdoptions', params: mockParams }),
  useFocusEffect: jest.fn(),
}));

const page = <T,>(items: T[]) => ({
  items,
  totalItems: items.length,
  totalPages: 1,
  currentPage: 1,
  itemsPerPage: 20,
  hasNextPage: false,
});
let mockListings: AdoptionListingDto[] = [];
let mockRequests: AdoptionRequestDto[] = [];
const mockListingQueries: any[] = [];
const mockRequestQueries: any[] = [];
const mockAccept = jest.fn(async (id: number, reply: string) =>
  requestFixture({
    id,
    status: AdoptionRequestStatus.Accepted,
    listerContactReply: reply,
    requesterContact: '+381 64 111 2222',
  })
);
const mockDecline = jest.fn(async (id: number, _reason?: string | null) =>
  requestFixture({ id, status: AdoptionRequestStatus.Declined })
);
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
const mockConfirm = jest.fn(async (id: number) =>
  listingFixture({ id, isMine: true, openRequestCount: 2, lastConfirmedAt: daysAgo(0) })
);
jest.mock('../services/adoption-listings', () => ({
  ...jest.requireActual('../services/adoption-listings'),
  confirmAdoptionListing: (id: number) => mockConfirm(id),
  getAdoptionListingsPage: async (q: any) => {
    mockListingQueries.push(q);
    return page(mockListings);
  },
  getAdoptionSummary: async () => ({
    activeListings: 2,
    listingsInReview: 0,
    listingsDeclined: 0,
    receivedPending: 3,
    sentOpen: 1,
    sentAccepted: 0,
    awaitingModeration: null,
    sentOpenTowardCap: 1,
    maxOpenListings: 5,
    maxOpenRequests: 5,
    fosteringNow: 1,
    fosteredOut: 3,
    staysEndingSoon: 1,
  }),
}));
jest.mock('../services/adoption-requests', () => ({
  ...jest.requireActual('../services/adoption-requests'),
  getAdoptionRequestsPage: async (q: any) => {
    mockRequestQueries.push(q);
    return page(mockRequests);
  },
  acceptAdoptionRequest: (id: number, reply: string) => mockAccept(id, reply),
  declineAdoptionRequest: (id: number, reason?: string | null) => mockDecline(id, reason),
}));
jest.mock('../services/users', () => ({
  ...jest.requireActual('../services/users'),
  getUser: async () => ({ id: 3, phone: '+381 63 555 0101', email: 'ana@example.rs' }),
}));
jest.mock('../services/adoption-agreement', () => ({
  ...jest.requireActual('../services/adoption-agreement'),
  getAdoptionAgreementInfo: async () => ({
    version: null,
    effectiveOn: null,
    isDraft: false,
    published: false,
    prevailingLanguage: 'sr',
    files: [],
  }),
}));
jest.mock('../components/shared/PrivateImage', () => {
  const { Text } = require('react-native');
  return { __esModule: true, default: () => <Text>private-image</Text> };
});

const mockBlock = jest.fn(async (_member: { id: number; displayName: string }) => true);
jest.mock('../hooks/useBlockUser', () => ({ useBlockUser: () => mockBlock }));

// The web dropdown measures its anchor before it draws, which never happens under Jest: list the
// options inline instead.
jest.mock('../components/shared/SelectMenu', () => {
  const { Pressable, Text, View } = require('react-native');
  return {
    __esModule: true,
    default: ({ visible, options }: any) =>
      visible ? (
        <View>
          {options.map((o: any) => (
            <Pressable key={o.key} onPress={o.onSelect}>
              <Text>{o.label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null,
  };
});

import MyAdoptionsScreen from '../screens/adoption-screen/containers/MyAdoptionsScreen';

beforeEach(() => {
  jest.clearAllMocks();
  clearCache();
  mockParams = {};
  mockListings = [listingFixture({ isMine: true, openRequestCount: 2 })];
  mockRequests = [requestFixture()];
  mockListingQueries.length = 0;
  mockRequestQueries.length = 0;
});
afterEach(() => setPlatform('web'));

describeBothLayouts('MyAdoptionsScreen', ({ renderScreen }) => {
  it('opens on My listings, newest first and open, with the counts from the summary', async () => {
    renderScreen(<MyAdoptionsScreen />);

    expect(await screen.findByText('Mila traži dom')).toBeTruthy();
    expect(mockListingQueries[0]).toMatchObject({ view: 1, isOpen: true, order: 1 });
    expect(screen.getByText('2 requests')).toBeTruthy();
    await waitFor(() => expect(screen.getByText('3')).toBeTruthy());
  });

  it('asks for the closed listings under Closed', async () => {
    mockParams = { closed: 'true' };
    renderScreen(<MyAdoptionsScreen />);
    await screen.findByText('Mila traži dom');
    expect(mockListingQueries.at(-1)).toMatchObject({ view: 1, isOpen: false });
  });

  it('marks a taken-down listing', async () => {
    mockListings = [listingFixture({ isMine: true, takenDown: true, approvalStatus: 2 })];
    renderScreen(<MyAdoptionsScreen />);
    expect(await screen.findByText('Taken down')).toBeTruthy();
    expect(screen.getAllByText('private-image').length).toBeGreaterThan(0);
  });

  it('asks about a listing unconfirmed for 30 days, and confirms it from under its card', async () => {
    mockListings = [
      listingFixture({ isMine: true, openRequestCount: 2, lastConfirmedAt: daysAgo(35) }),
    ];
    renderScreen(<MyAdoptionsScreen />);

    expect(await screen.findByText('Still looking for a home?')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByText('Still available'));
    });

    expect(mockConfirm).toHaveBeenCalledWith(12);
    expect(mockShowSuccess).toHaveBeenCalledWith('Thanks: Mila stays in the list.');
    // The card takes the confirmed listing, which asks nothing more.
    await waitFor(() => expect(screen.queryByText('Still looking for a home?')).toBeNull());
    expect(screen.getByText('Mila traži dom')).toBeTruthy();
  });

  it('marks a listing hidden for want of a confirmation', async () => {
    mockListings = [
      listingFixture({ isMine: true, lastConfirmedAt: daysAgo(50), isUnconfirmed: true }),
    ];
    renderScreen(<MyAdoptionsScreen />);

    expect(await screen.findByText('Hidden: confirm it')).toBeTruthy();
    expect(screen.getByText('Still available')).toBeTruthy();
    // Not public, so its photo loads with the session.
    expect(screen.getAllByText('private-image').length).toBeGreaterThan(0);
  });

  it('tells the member their request has had no answer for a week', async () => {
    mockParams = { tab: 'sent' };
    mockRequests = [
      requestFixture({ isMine: true, isForMyListing: false, createdAt: daysAgo(10) }),
    ];
    renderScreen(<MyAdoptionsScreen />);

    expect(
      await screen.findByText(
        'Sent 10 days ago, no answer yet. You can withdraw it and ask about another animal.'
      )
    ).toBeTruthy();
  });

  it('lists the requests received on one listing', async () => {
    mockParams = { tab: 'received', listingId: 12 };
    renderScreen(<MyAdoptionsScreen />);

    expect(await screen.findByText('Marko J.')).toBeTruthy();
    expect(mockRequestQueries.at(-1)).toMatchObject({
      view: 1,
      isOpen: true,
      adoptionListingId: 12,
    });
    expect(screen.getByText('Requests for Mila traži dom')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Show requests for all listings'));
    expect(mockSetParams).toHaveBeenCalledWith({ listingId: undefined });
  });

  it('accepts with a chosen contact, and needs one', async () => {
    mockParams = { tab: 'received' };
    renderScreen(<MyAdoptionsScreen />);
    await screen.findByText('Marko J.');

    fireEvent.press(screen.getByText('Accept'));
    expect(await screen.findByText("Accept Marko J.'s request?")).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getAllByText('Accept').at(-1)!);
    });
    expect(mockAccept).not.toHaveBeenCalled();
    expect(screen.getAllByText('Choose how Marko J. can reach you.').length).toBeGreaterThan(0);

    fireEvent.press(await screen.findByText('Phone · +381 63 555 0101'));
    await act(async () => {
      fireEvent.press(screen.getAllByText('Accept').at(-1)!);
    });
    expect(mockAccept).toHaveBeenCalledWith(70, '+381 63 555 0101');
    expect(mockShowSuccess).toHaveBeenCalledWith(
      "Request accepted. You can now see each other's contact."
    );
    // Accepted is still open: the card stays, with its new status.
    expect(await screen.findByText('Accepted')).toBeTruthy();
  });

  it('declines with an optional reason and drops the row from Open', async () => {
    mockParams = { tab: 'received' };
    renderScreen(<MyAdoptionsScreen />);
    await screen.findByText('Marko J.');

    fireEvent.press(screen.getByText('Decline'));
    await act(async () => {
      fireEvent.press(screen.getAllByText('Decline').at(-1)!);
    });
    expect(mockDecline).toHaveBeenCalledWith(70, null);
    await waitFor(() => expect(screen.queryByText('Marko J.')).toBeNull());
  });

  it('reloads when an answer lost a race', async () => {
    mockParams = { tab: 'received' };
    mockDecline.mockRejectedValueOnce(new ApiError('This request is closed.', 400));
    renderScreen(<MyAdoptionsScreen />);
    await screen.findByText('Marko J.');
    const before = mockRequestQueries.length;

    fireEvent.press(screen.getByText('Decline'));
    await act(async () => {
      fireEvent.press(screen.getAllByText('Decline').at(-1)!);
    });
    expect(mockShowError).toHaveBeenCalledWith('This request is closed.');
    await waitFor(() => expect(mockRequestQueries.length).toBeGreaterThan(before));
  });

  it("shows a sent request's animal, and a taken-down one without its title", async () => {
    mockParams = { tab: 'sent' };
    const removed = requestFixture({ id: 71, isMine: true, isForMyListing: false });
    removed.adoptionListing = {
      ...removed.adoptionListing,
      title: null,
      name: null,
      breed: null,
      city: null,
      photoUrl: null,
      takenDown: true,
    };
    mockRequests = [requestFixture({ isMine: true, isForMyListing: false }), removed];
    renderScreen(<MyAdoptionsScreen />);

    expect(await screen.findByText('Mila traži dom')).toBeTruthy();
    expect(mockRequestQueries.at(-1)).toMatchObject({ view: 0, isOpen: true });
    expect(screen.getByText('Listing removed by moderators')).toBeTruthy();
    expect(screen.getAllByText('Withdraw request').length).toBe(2);
  });

  it("shows the giver's contact on an accepted sent request", async () => {
    mockParams = { tab: 'sent' };
    mockRequests = [
      requestFixture({
        isMine: true,
        isForMyListing: false,
        status: AdoptionRequestStatus.Accepted,
        listerContactReply: 'ana@example.rs',
        requesterContact: '+381 64 111 2222',
      }),
    ];
    renderScreen(<MyAdoptionsScreen />);

    expect(await screen.findByText('ana@example.rs')).toBeTruthy();
    expect(screen.getByText('Before the handover')).toBeTruthy();
  });

  it('says when nothing was sent yet', async () => {
    mockParams = { tab: 'sent' };
    mockRequests = [];
    renderScreen(<MyAdoptionsScreen />);
    expect(await screen.findByText("You haven't asked to adopt yet.")).toBeTruthy();
  });
  it('reports or blocks the other side from a card, and reloads after a block', async () => {
    mockParams = { tab: 'received' };
    renderScreen(<MyAdoptionsScreen />);
    await screen.findByText('Marko J.');
    const before = mockRequestQueries.length;

    fireEvent.press(screen.getByLabelText('More actions'));
    fireEvent.press(screen.getByText('Block Marko J.'));
    await waitFor(() => expect(mockBlock).toHaveBeenCalled());
    await waitFor(() => expect(mockRequestQueries.length).toBeGreaterThan(before));
  });
});

describeBothLayouts('MyAdoptionsScreen: Fostering', ({ renderScreen }) => {
  const inDays = (n: number) => {
    const d = new Date(Date.now() + n * 86_400_000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const stayRequest = (over: Partial<AdoptionRequestDto> = {}): AdoptionRequestDto => {
    const base = requestFixture({
      status: AdoptionRequestStatus.Completed,
      stay: {
        startedOn: inDays(-30),
        until: inDays(5),
        endedAt: null,
        outcome: null,
        endNote: null,
        carerCannotContinueAt: null,
        carerCannotContinueReason: null,
        inProgress: true,
      },
    });
    return {
      ...base,
      adoptionListing: { ...base.adoptionListing, purpose: 1, fosterWeeks: 6, status: 4 },
      ...over,
    };
  };

  it('lists the stays in progress, soonest end first, with no Open or Closed', async () => {
    mockParams = { tab: 'fostering' };
    mockRequests = [stayRequest()];
    renderScreen(<MyAdoptionsScreen />);

    expect(await screen.findByTestId('foster-stay-card-70')).toBeTruthy();
    expect(mockRequestQueries.at(-1)).toMatchObject({ view: 3 });
    expect(mockRequestQueries.at(-1).isOpen).toBeUndefined();
    expect(screen.queryByText('Open')).toBeNull();
    expect(screen.getByText('Carer: Marko J.')).toBeTruthy();
    expect(screen.getByText('Ends in 5 days')).toBeTruthy();
    expect(screen.getByText('Open the stay')).toBeTruthy();
    // The tab counts the member's stays on both sides (1 as carer + 3 as lister).
    await waitFor(() => expect(screen.getByText('4')).toBeTruthy());
  });

  it('says when a stay’s end has passed and when the carer can’t continue', async () => {
    mockParams = { tab: 'fostering' };
    const base = stayRequest();
    mockRequests = [
      stayRequest({
        isMine: true,
        isForMyListing: false,
        stay: { ...base.stay!, until: inDays(-3), carerCannotContinueAt: '2026-12-10T10:00:00Z' },
      }),
    ];
    renderScreen(<MyAdoptionsScreen />);

    expect(await screen.findByText(/Was due to end on/)).toBeTruthy();
    expect(screen.getByText('Lister: Ana P.')).toBeTruthy();
    expect(screen.getByText("You can't continue")).toBeTruthy();
  });

  it('points to the animals that need a temporary home when there is no stay', async () => {
    mockParams = { tab: 'fostering' };
    mockRequests = [];
    renderScreen(<MyAdoptionsScreen />);

    fireEvent.press(await screen.findByText('Animals that need a temporary home'));
    expect(mockNavigate).toHaveBeenCalledWith('AdoptionList', { purpose: 'foster' });
  });
});
