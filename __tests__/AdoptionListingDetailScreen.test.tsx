import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { describeBothLayouts, setPlatform } from './test-utils';
import { clearCache } from '../services/cache';
import { ApiError } from '../services/http';
import { listingFixture } from './adoptionFixtures';
import { AdoptionListingStatus, type AdoptionListingDto } from '../services/adoption-listings';
import { AdoptionRequestStatus } from '../services/adoption-requests';

/**
 * One listing for each kind of viewer (backend docs/community/adoption-frontend.md §6.3.2, §4.3):
 * guest, member, the lister, an admin, a business login; and its photos by who may see them.
 */

let mockAuth: any = {
  isLoggedIn: true,
  isProviderProfile: false,
  isAdmin: false,
  currentUser: { id: 7 },
};
jest.mock('../context/AuthContext', () => ({ useAuth: () => mockAuth }));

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
jest.mock('../context/ToastContext', () => ({
  useToast: () => ({ showError: jest.fn(), showSuccess: jest.fn(), showToast: jest.fn() }),
}));

const mockCommunityAction = jest.fn((action: () => void, _options?: object) => action());
jest.mock('../hooks/useCommunityAction', () => ({ useCommunityAction: () => mockCommunityAction }));

let mockCanShare = true;
jest.mock('../services/share', () => ({
  canShare: () => mockCanShare,
  shareLink: jest.fn(async () => 'shared'),
}));

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, canGoBack: () => true, goBack: jest.fn() }),
  useRoute: () => ({ name: 'AdoptionListingDetail', key: 'k', params: { listingId: 12 } }),
  useFocusEffect: jest.fn(),
}));

let mockListing: () => Promise<AdoptionListingDto> = async () => listingFixture();
jest.mock('../services/adoption-listings', () => ({
  ...jest.requireActual('../services/adoption-listings'),
  getAdoptionListing: () => mockListing(),
  getAdoptionSummary: async () => ({ sentOpenTowardCap: 1, maxOpenRequests: 5 }),
}));
jest.mock('../services/users', () => ({
  ...jest.requireActual('../services/users'),
  getUser: async () => ({ id: 7, dateOfBirth: '1990-05-01' }),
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
jest.mock('../components/community/NoticeContactLine', () => {
  const { Text } = require('react-native');
  return { __esModule: true, default: () => <Text>notice-contact-line</Text> };
});

import AdoptionListingDetailScreen from '../screens/adoption-screen/containers/AdoptionListingDetailScreen';

beforeEach(() => {
  jest.clearAllMocks();
  clearCache();
  mockAuth = { isLoggedIn: true, isProviderProfile: false, isAdmin: false, currentUser: { id: 7 } };
  mockCanShare = true;
  mockListing = async () => listingFixture();
});

afterEach(() => setPlatform('web'));

describeBothLayouts('AdoptionListingDetailScreen', ({ renderScreen }) => {
  it('shows the animal: facts, temperament in words, health, where, who listed it', async () => {
    renderScreen(<AdoptionListingDetailScreen />);

    expect((await screen.findAllByText('Mila traži dom')).length).toBeGreaterThan(0);
    expect(screen.getByText('Dog')).toBeTruthy();
    expect(screen.getByText('A calm dog who loves long walks.')).toBeTruthy();
    expect(screen.getByText('Good with cats')).toBeTruthy();
    expect(screen.getAllByText('Not tested').length).toBeGreaterThan(0);
    expect(screen.getByText('Declared by the giver — have the chip read at a vet.')).toBeTruthy();
    expect(screen.getByText('Ana P.')).toBeTruthy();
    expect(
      screen.getByText('Adoption is free. Never pay a deposit, a fee or anything in advance.')
    ).toBeTruthy();
  });

  it('lets a member ask to adopt, resuming the request form after a guest signs in', async () => {
    renderScreen(<AdoptionListingDetailScreen />);

    fireEvent.press(await screen.findByText('Request adoption'));

    expect(mockCommunityAction).toHaveBeenCalledWith(expect.any(Function), {
      resumePath: 'community/adoption/12/request',
    });
    expect(mockNavigate).toHaveBeenCalledWith(
      'RequestAdoption',
      expect.objectContaining({ listingId: 12 })
    );
  });

  it('offers a guest the request too (signing in first)', async () => {
    mockAuth = { isLoggedIn: false, isProviderProfile: false, isAdmin: false, currentUser: null };
    renderScreen(<AdoptionListingDetailScreen />);

    expect(await screen.findByText('Request adoption')).toBeTruthy();
  });

  it("opens the viewer's own open request instead of a second one", async () => {
    mockListing = async () =>
      listingFixture({
        myRequest: { id: 40, status: AdoptionRequestStatus.Pending, decidedAt: null },
      });
    renderScreen(<AdoptionListingDetailScreen />);

    expect(await screen.findByText("You've asked to adopt Mila · Pending.")).toBeTruthy();
    fireEvent.press(screen.getByText('View your request'));
    expect(mockNavigate).toHaveBeenCalledWith('AdoptionRequestDetail', { requestId: 40 });
  });

  it('explains a reserved animal and disables the request', async () => {
    mockListing = async () =>
      listingFixture({ status: AdoptionListingStatus.Reserved, acceptsRequests: false });
    renderScreen(<AdoptionListingDetailScreen />);

    expect(
      await screen.findByText(
        "Mila is reserved for another adopter. Requests reopen if that adoption doesn't go ahead."
      )
    ).toBeTruthy();
    expect(screen.getAllByText('Reserved').length).toBeGreaterThan(0);
  });

  it('gives the lister and an admin no request button', async () => {
    mockListing = async () => listingFixture({ isMine: true });
    const { unmount } = renderScreen(<AdoptionListingDetailScreen />);
    await screen.findByText('A calm dog who loves long walks.');
    expect(screen.queryByText('Request adoption')).toBeNull();
    unmount();

    clearCache();
    mockAuth = { ...mockAuth, isAdmin: true };
    mockListing = async () => listingFixture();
    renderScreen(<AdoptionListingDetailScreen />);
    await screen.findByText('A calm dog who loves long walks.');
    expect(screen.queryByText('Request adoption')).toBeNull();
  });

  it('tells a business login that adoption needs a personal account', async () => {
    mockAuth = { ...mockAuth, isProviderProfile: true };
    renderScreen(<AdoptionListingDetailScreen />);

    expect(await screen.findByText(/Adoption needs a personal account/)).toBeTruthy();
    expect(screen.queryByText('Request adoption')).toBeNull();
  });

  it('reads a 404 as a listing no longer available', async () => {
    mockListing = async () => {
      throw new ApiError('Not found', 404);
    };
    renderScreen(<AdoptionListingDetailScreen />);

    expect(await screen.findByText("This listing isn't available any more.")).toBeTruthy();
  });

  it('shows the photos of a listing that is not public only to its lister and admins', async () => {
    mockListing = async () =>
      listingFixture({ approvalStatus: 0, acceptsRequests: false, isMine: true });
    const { unmount } = renderScreen(<AdoptionListingDetailScreen />);
    expect((await screen.findAllByText('private-image')).length).toBeGreaterThan(0);
    unmount();

    clearCache();
    mockListing = async () => listingFixture({ approvalStatus: 0, acceptsRequests: false });
    renderScreen(<AdoptionListingDetailScreen />);
    expect(
      await screen.findByText("Photos aren't shown: this listing is no longer public.")
    ).toBeTruthy();
  });

  it('offers Share only for a public listing in a build that can share', async () => {
    const { unmount } = renderScreen(<AdoptionListingDetailScreen />);
    await screen.findByText('A calm dog who loves long walks.');
    expect(
      screen.queryAllByText('Share').length + screen.queryAllByLabelText('Share').length
    ).toBeGreaterThan(0);
    unmount();

    clearCache();
    mockCanShare = false;
    renderScreen(<AdoptionListingDetailScreen />);
    await screen.findByText('A calm dog who loves long walks.');
    expect(screen.queryByText('Share')).toBeNull();
    expect(screen.queryByLabelText('Share')).toBeNull();
  });
  // ── Report and block (FE-A7) ──────────────────────────────────────────────────────────
  /** The phone keeps the actions behind "More actions"; the web lists them in the aside. */
  const openActions = () => {
    const more = screen.queryByLabelText('More actions');
    if (more) fireEvent.press(more);
  };

  it('lets a member report the listing and block its lister, with the notice line', async () => {
    renderScreen(<AdoptionListingDetailScreen />);
    await screen.findByText('Request adoption');
    expect(screen.getByText('notice-contact-line')).toBeTruthy();

    openActions();
    fireEvent.press(screen.getByText('Report listing'));
    expect(await screen.findByText('Report this listing')).toBeTruthy();
  });

  it('leaves the page once the lister is blocked', async () => {
    renderScreen(<AdoptionListingDetailScreen />);
    await screen.findByText('Request adoption');

    openActions();
    fireEvent.press(screen.getByText('Block Ana P.'));
    await waitFor(() =>
      expect(mockBlock).toHaveBeenCalledWith({ id: 3, displayName: 'Ana P.', avatarUrl: null })
    );
  });

  it('offers no Block for a closed account, and nothing to the lister', async () => {
    mockListing = async () => listingFixture({ listedBy: null });
    const { unmount } = renderScreen(<AdoptionListingDetailScreen />);
    await screen.findByText('Request adoption');
    openActions();
    expect(screen.getByText('Report listing')).toBeTruthy();
    expect(screen.queryByText(/^Block /)).toBeNull();
    unmount();

    clearCache();
    mockListing = async () => listingFixture({ isMine: true, openRequestCount: 0 });
    renderScreen(<AdoptionListingDetailScreen />);
    await screen.findByTestId('owner-listing-panel');
    expect(screen.queryByLabelText('More actions')).toBeNull();
    expect(screen.queryByText('Report listing')).toBeNull();
  });
});

// FE-FO1 (backend docs/community/fostering.md §5.2): a foster listing's page.
describeBothLayouts('AdoptionListingDetailScreen — fostering', ({ renderScreen }) => {
  const fosterListing = (over: Partial<AdoptionListingDto> = {}) =>
    listingFixture({
      title: 'Maza traži privremeni smeštaj',
      name: 'Maza',
      species: 2,
      purpose: 1,
      fosterWeeks: 8,
      fosterProvides: 3,
      fosterMayAdopt: true,
      ...over,
    });

  it('says how long, what is provided and whether the carer may keep the animal', async () => {
    mockListing = async () => fosterListing();
    renderScreen(<AdoptionListingDetailScreen />);

    expect(await screen.findByText('About 8 weeks')).toBeTruthy();
    expect(screen.getAllByText('Temporary home').length).toBeGreaterThan(0);
    expect(screen.getByText('Food, Vet costs')).toBeTruthy();
    expect(screen.getByText('The carer may keep the animal at the end')).toBeTruthy();
    // No fostering agreement exists: its own reminder instead of the agreement card.
    expect(
      screen.getByText(
        "Write down together what you agree: how long, who pays for what, and what happens if it doesn't work out."
      )
    ).toBeTruthy();
    expect(screen.queryByText('Responsible Adoption Agreement')).toBeNull();
  });

  it('asks for an offer of a temporary home', async () => {
    mockListing = async () => fosterListing();
    renderScreen(<AdoptionListingDetailScreen />);
    fireEvent.press(await screen.findByText('Offer a temporary home'));
    expect(mockNavigate).toHaveBeenCalledWith(
      'RequestAdoption',
      expect.objectContaining({ listingId: 12 })
    );
    expect(screen.queryByText('Request adoption')).toBeNull();
  });

  it('opens the stay for its carer while the animal is with them', async () => {
    mockListing = async () =>
      fosterListing({
        status: AdoptionListingStatus.Fostered,
        acceptsRequests: false,
        myRequest: { id: 44, status: AdoptionRequestStatus.Completed, decidedAt: null },
      });
    renderScreen(<AdoptionListingDetailScreen />);

    expect(await screen.findByText('Maza is staying with you.')).toBeTruthy();
    fireEvent.press(screen.getByText('Open the stay'));
    expect(mockNavigate).toHaveBeenCalledWith('AdoptionRequestDetail', { requestId: 44 });
  });
});
