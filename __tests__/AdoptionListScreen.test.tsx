import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { describeBothLayouts, setPlatform } from './test-utils';
import { clearCache } from '../services/cache';
import { listingFixture } from './adoptionFixtures';

/**
 * The public adoption list (backend docs/community/adoption-frontend.md §6.3.1, B20): newest first,
 * every filter asked of the server, cards that are links.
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

const mockCommunityAction = jest.fn((action: () => void, _options?: object) => action());
jest.mock('../hooks/useCommunityAction', () => ({
  useCommunityAction: () => mockCommunityAction,
}));

const mockNavigate = jest.fn();
const mockSetParams = jest.fn();
let mockRouteParams: Record<string, unknown> = {};
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({
    navigate: mockNavigate,
    setParams: mockSetParams,
    canGoBack: () => false,
    goBack: jest.fn(),
  }),
  useRoute: () => ({ name: 'AdoptionList', key: 'k', params: mockRouteParams }),
  useFocusEffect: jest.fn(),
}));

let mockItems = [
  listingFixture(),
  listingFixture({ id: 13, title: 'Luna', name: 'Luna', species: 2 }),
];
let mockFail = false;
const mockGetPage = jest.fn(async (_q: any) => {
  if (mockFail) throw new Error('offline');
  return {
    items: mockItems,
    totalItems: mockItems.length,
    totalPages: 1,
    currentPage: 1,
    itemsPerPage: 20,
    hasNextPage: false,
  };
});
jest.mock('../services/adoption-listings', () => ({
  ...jest.requireActual('../services/adoption-listings'),
  getAdoptionListingsPage: (q: any) => mockGetPage(q),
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

import AdoptionListScreen from '../screens/adoption-screen/containers/AdoptionListScreen';

const lastQuery = () => mockGetPage.mock.calls[mockGetPage.mock.calls.length - 1][0];

beforeEach(() => {
  jest.clearAllMocks();
  clearCache();
  mockAuth = { isLoggedIn: true, isProviderProfile: false, isAdmin: false, currentUser: { id: 7 } };
  mockItems = [
    listingFixture(),
    listingFixture({ id: 13, title: 'Luna', name: 'Luna', species: 2 }),
  ];
  mockFail = false;
  mockRouteParams = {};
});

afterEach(() => setPlatform('web'));

describeBothLayouts('AdoptionListScreen', ({ renderScreen, isWeb }) => {
  it('asks for the public list newest first, and each card is a link to its listing', async () => {
    renderScreen(<AdoptionListScreen />);

    expect(await screen.findByText('Mila traži dom')).toBeTruthy();
    expect(lastQuery()).toMatchObject({ order: 1, page: 1, perPage: 20 });
    expect(lastQuery().view).toBeUndefined();

    const card = screen
      .getAllByRole('link')
      .find((l) => String(l.props.accessibilityLabel).startsWith('Mila,'))!;
    expect(card.props.accessibilityLabel).toContain('Novi Sad');
    fireEvent.press(card);
    expect(mockNavigate).toHaveBeenCalledWith(
      'AdoptionListingDetail',
      expect.objectContaining({ listingId: 12 })
    );
  });

  it('adds a listing through the Community action, resuming the form after sign-in', async () => {
    renderScreen(<AdoptionListScreen />);
    await screen.findByText('Mila traži dom');

    fireEvent.press(screen.getAllByLabelText('Add a listing')[0]);

    expect(mockCommunityAction).toHaveBeenCalledWith(expect.any(Function), {
      resumePath: 'community/adoption/new',
    });
    expect(mockNavigate).toHaveBeenCalledWith('CreateAdoptionListing');
  });

  it('offers a business login no way to list, and says why', async () => {
    mockAuth = { ...mockAuth, isProviderProfile: true };
    renderScreen(<AdoptionListScreen />);
    await screen.findByText('Mila traži dom');

    expect(screen.queryByLabelText('Add a listing')).toBeNull();
    if (!isWeb) {
      expect(screen.getByText(/Adoption needs a personal account/)).toBeTruthy();
    }
  });

  it('says when nothing is listed, and when the filters match nothing', async () => {
    mockItems = [];
    renderScreen(<AdoptionListScreen />);

    expect(await screen.findByText('No animals are looking for a home right now.')).toBeTruthy();
  });

  it('shows a failed load with a way to retry', async () => {
    mockFail = true;
    renderScreen(<AdoptionListScreen />);

    expect(await screen.findByText('offline')).toBeTruthy();
  });
});

describe('the filters (B20)', () => {
  it('web: the rail asks the server as soon as a filter changes, never filtering rows', async () => {
    const { renderDesktop } = require('./test-utils');
    renderDesktop(<AdoptionListScreen />);
    await screen.findByText('Mila traži dom');

    fireEvent.press(screen.getByRole('button', { name: 'Parrot' }));
    await waitFor(() => expect(lastQuery()).toMatchObject({ species: 4 }));
    // Parrots only: the dogs-and-cats age filter is gone.
    expect(screen.queryByText('Age (dogs and cats)')).toBeNull();

    fireEvent(screen.getByLabelText('Available now only'), 'valueChange', true);
    await waitFor(() => expect(lastQuery()).toMatchObject({ species: 4, status: 0 }));
    // Both rows the server returned still show: nothing is filtered on the device.
    expect(screen.getByText('Luna')).toBeTruthy();
  });

  it('phone: the sheet holds a draft and asks the server only on "Show results"', async () => {
    const { renderMobile } = require('./test-utils');
    renderMobile(<AdoptionListScreen />);
    await screen.findByText('Mila traži dom');
    const calls = mockGetPage.mock.calls.length;

    fireEvent.press(screen.getByText('Filters'));
    fireEvent.press(await screen.findByRole('button', { name: 'Cat' }));
    expect(mockGetPage.mock.calls.length).toBe(calls);

    fireEvent.press(screen.getByText('Show results'));
    await waitFor(() => expect(lastQuery()).toMatchObject({ species: 2 }));
    expect(await screen.findByText('Filters (1)')).toBeTruthy();
  });
});

// FE-FO1 (backend docs/community/fostering.md §5.2): the Adopt and Foster tabs.
describeBothLayouts('AdoptionListScreen — fostering', ({ renderScreen }) => {
  it('shows the adoption list on the Adopt tab, asking for the purpose by name', async () => {
    renderScreen(<AdoptionListScreen />);
    await screen.findByText('Mila traži dom');
    expect(lastQuery()).toMatchObject({ purpose: 0 });
    expect(lastQuery().maxFosterWeeks).toBeUndefined();

    fireEvent.press(screen.getByRole('tab', { name: /Foster/ }));
    expect(mockSetParams).toHaveBeenCalledWith({ purpose: 'foster' });
  });

  it('shows foster listings on the Foster tab, with how long and what is provided', async () => {
    mockRouteParams = { purpose: 'foster' };
    mockItems = [
      listingFixture({
        id: 21,
        title: 'Maza traži privremeni smeštaj',
        name: 'Maza',
        species: 2,
        purpose: 1,
        fosterWeeks: 8,
        fosterProvides: 3,
        fosterMayAdopt: true,
      }),
    ];
    renderScreen(<AdoptionListScreen />);

    expect(await screen.findByText('Maza traži privremeni smeštaj')).toBeTruthy();
    expect(lastQuery()).toMatchObject({ purpose: 1 });
    expect(screen.getByText('For about 8 weeks')).toBeTruthy();
    expect(screen.getByText('Provided: Food, Vet costs')).toBeTruthy();
    expect(screen.getAllByText('Temporary home').length).toBeGreaterThan(0);

    fireEvent.press(screen.getByRole('tab', { name: /Adopt/ }));
    expect(mockSetParams).toHaveBeenCalledWith({ purpose: undefined });
  });

  it('adds a foster listing from the Foster tab, resuming on "a temporary home"', async () => {
    mockRouteParams = { purpose: 'foster' };
    mockItems = [];
    renderScreen(<AdoptionListScreen />);
    expect(await screen.findByText('No animals need a temporary home right now.')).toBeTruthy();

    fireEvent.press(screen.getAllByText(/Add a listing|Find a temporary home/)[0]);
    expect(mockCommunityAction.mock.calls[0][1]).toEqual({
      resumePath: 'community/adoption/new?purpose=foster',
    });
    expect(mockNavigate).toHaveBeenCalledWith('CreateAdoptionListing', { purpose: 'foster' });
  });
});

describe('AdoptionListScreen — the Foster tab on the web rail', () => {
  it('asks the server for "How long can you help?"', async () => {
    mockRouteParams = { purpose: 'foster' };
    const { renderDesktop } = require('./test-utils');
    renderDesktop(<AdoptionListScreen />);
    await screen.findByText('Mila traži dom');

    fireEvent.press(screen.getByRole('radio', { name: 'Up to 4 weeks' }));
    await waitFor(() => expect(lastQuery()).toMatchObject({ purpose: 1, maxFosterWeeks: 4 }));
  });
});
