import React from 'react';
import { Text } from 'react-native';
import { render, screen, within } from '@testing-library/react-native';
import { withProviders, setViewport, setPlatform } from '../test-utils';

/**
 * B22 — the Community tab budget. The phone bar shows at most five tabs: an account that would
 * get six (an admin who is also a partner) loses the Community tab, which
 * the Profile menu then lists. The web sidebar is not budgeted and always lists it.
 */

let mockLiveAreas: string[] = ['adoption', 'health', 'forum'];
// What this build shows of adoption and the forum (a public build without a support address
// hides both; navigation/communityAreas.ts). Health and the Community tab always show.
jest.mock('../../navigation/communityAreas', () => ({
  isCommunityAreaShown: (area: string) => area === 'health' || mockLiveAreas.includes(area),
}));

jest.mock('../../navigation/navigationRef', () => ({
  navigationRef: {
    isReady: () => true,
    getCurrentRoute: () => ({ name: 'Home' }),
    addListener: () => () => {},
  },
  navigateFromOutside: jest.fn(),
  resetFromOutside: jest.fn(),
}));

let mockRoles = { isPartner: true, isAdmin: true, isProviderProfile: false, isLoggedIn: true };
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    ...mockRoles,
    currentUser: { id: 1, firstName: 'Ana', lastName: 'Petrović', email: 'ana@example.com' },
    signOut: jest.fn(),
  }),
}));

jest.mock('../../context/LocaleContext', () => {
  const { translate } = jest.requireActual('../../i18n');
  const value = {
    t: (key: string, params?: Record<string, unknown>) => translate('en', key, params),
    tEnum: (_n: string, v: unknown) => String(v),
    language: 'en',
  };
  return { useLocale: () => value };
});

jest.mock('../../context/NotificationsContext', () => ({
  useNotifications: () => ({ unreadCount: 0, refreshUnreadCount: jest.fn(), subscribe: jest.fn() }),
}));
jest.mock('../../context/MessagesContext', () => ({
  useMessages: () => ({ unreadCount: 0, refreshUnreadCount: jest.fn() }),
}));

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn(), canGoBack: () => false, goBack: jest.fn() }),
  useRoute: () => ({ name: 'Home', key: 'k', params: undefined }),
}));

import AppShell from '../../components/layout/AppShell';
import TabBar from '../../components/shared/TabBar';

const tabLabels = () => screen.getAllByRole('tab').map((tab) => tab.props.accessibilityLabel);

beforeEach(() => {
  mockLiveAreas = ['adoption', 'health', 'forum'];
  mockRoles = { isPartner: true, isAdmin: true, isProviderProfile: false, isLoggedIn: true };
});

afterEach(() => {
  jest.restoreAllMocks();
  setPlatform('web');
});

describe('the phone bar', () => {
  it('gives an admin who is also a partner five tabs, without Community', () => {
    setViewport('mobile');
    render(withProviders(<TabBar />));

    expect(tabLabels()).toEqual(['Home', 'Search', 'Partner', 'Admin', 'Profile']);
  });

  it('keeps Community as a tab for a partner', () => {
    mockRoles = { ...mockRoles, isAdmin: false };
    setViewport('mobile');
    render(withProviders(<TabBar />));

    expect(tabLabels()).toEqual(['Home', 'Search', 'Community', 'Partner', 'Profile']);
  });

  it('keeps the Community tab in a public build without a support address (health)', () => {
    mockLiveAreas = [];
    mockRoles = { ...mockRoles, isAdmin: false, isPartner: false };
    setViewport('mobile');
    render(withProviders(<TabBar />));

    expect(tabLabels()).toEqual(['Home', 'Search', 'Community', 'Profile']);
  });

  it('keeps each label on one line', () => {
    mockRoles = { ...mockRoles, isAdmin: false };
    setViewport('mobile');
    render(withProviders(<TabBar />));

    const label = within(screen.getByLabelText('Community')).getByText('Community');
    expect(label.props.numberOfLines).toBe(1);
  });
});

describe('the web sidebar', () => {
  it('lists Community and its group for an admin who is also a partner', () => {
    setViewport('desktop');
    render(
      withProviders(
        <AppShell signedIn>
          <Text>screen body</Text>
        </AppShell>
      )
    );

    const nav = screen.getByLabelText('Main navigation');
    expect(within(nav).getAllByText('Community').length).toBeGreaterThanOrEqual(1);
    expect(within(nav).getByText('Adoption')).toBeTruthy();
    expect(within(nav).getByText('Health records')).toBeTruthy();
    expect(within(nav).getByText('Forum')).toBeTruthy();
  });

  it('lists only Health records in a public build without a support address', () => {
    mockLiveAreas = [];
    setViewport('desktop');
    render(
      withProviders(
        <AppShell signedIn>
          <Text>screen body</Text>
        </AppShell>
      )
    );

    const nav = screen.getByLabelText('Main navigation');
    expect(within(nav).getAllByText('Community').length).toBeGreaterThanOrEqual(1);
    expect(within(nav).getByText('Health records')).toBeTruthy();
    expect(within(nav).queryByText('Adoption')).toBeNull();
    expect(within(nav).queryByText('Forum')).toBeNull();
  });
});
