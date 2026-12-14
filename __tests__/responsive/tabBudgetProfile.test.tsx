import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';
import { renderDesktop, renderMobile, setPlatform } from '../test-utils';

/**
 * B22, the Profile half: the tab the phone bar had no room for (Community, for an admin who is
 * also a partner) becomes a Profile-menu tile on the phone design. The web sidebar lists it, so the
 * web Profile page has no such tile.
 */

let mockLiveAreas: string[] = ['adoption', 'health', 'forum'];
// What this build shows of adoption and the forum (a public build without a support address
// hides both; navigation/communityAreas.ts). Health and the Community tab always show.
jest.mock('../../navigation/communityAreas', () => ({
  isCommunityAreaShown: (area: string) => area === 'health' || mockLiveAreas.includes(area),
}));

let mockRoles = { isPartner: true, isAdmin: true };
jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    ...mockRoles,
    isProviderProfile: false,
    isLoggedIn: true,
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

jest.mock('../../services/users', () => ({ getUser: jest.fn(() => new Promise(() => {})) }));
jest.mock('../../services/bookings', () => ({
  ...jest.requireActual('../../services/bookings'),
  countBookings: jest.fn(() => new Promise(() => {})),
}));

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => {
  const React = jest.requireActual('react');
  return {
    ...jest.requireActual('@react-navigation/native'),
    useNavigation: () => ({ navigate: mockNavigate, canGoBack: () => false, goBack: jest.fn() }),
    useRoute: () => ({ name: 'Profile', key: 'k', params: undefined }),
    // Runs the screen's focus effect once, as a first focus would; there is no navigator here.
    useFocusEffect: (effect: () => void) => React.useEffect(() => effect(), [effect]),
  };
});

import ProfileScreen from '../../screens/profile-screen/containers/ProfileScreen';

beforeEach(() => {
  jest.clearAllMocks();
  mockLiveAreas = ['adoption', 'health', 'forum'];
  mockRoles = { isPartner: true, isAdmin: true };
});

afterEach(() => {
  jest.restoreAllMocks();
  setPlatform('web');
});

it('lists the dropped Community tab in the phone Profile menu, and opens it', () => {
  renderMobile(<ProfileScreen />);

  fireEvent.press(screen.getByText('Community'));

  expect(screen.getByText('Pet people helping pet people')).toBeTruthy();
  expect(mockNavigate).toHaveBeenCalledWith('MainTabs', { screen: 'Community', params: undefined });
});

it('has no such tile when the bar has room (a partner)', () => {
  mockRoles = { isPartner: true, isAdmin: false };
  renderMobile(<ProfileScreen />);

  expect(screen.queryByText('Pet people helping pet people')).toBeNull();
});

it('has no such tile on the web design, where the sidebar lists Community', () => {
  renderDesktop(<ProfileScreen />);

  expect(screen.queryByText('Pet people helping pet people')).toBeNull();
});

it('keeps the tile in a public build without a support address, where health still shows', () => {
  mockLiveAreas = [];
  renderMobile(<ProfileScreen />);

  expect(screen.getByText('Pet people helping pet people')).toBeTruthy();
});
