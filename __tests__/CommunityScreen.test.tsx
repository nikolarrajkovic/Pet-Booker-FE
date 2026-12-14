import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';
import { describeBothLayouts } from './test-utils';
import { takePendingDeepLink } from '../navigation/pendingDeepLink';

/**
 * The Community hub (backend docs/community/foundations.md §6.4): a card per live area, the
 * shortcuts under them, and what a guest and a business login get.
 */

// The areas this build shows (adoption and the forum hide in a public build without a support
// address; health always shows: navigation/communityAreas.ts).
let mockLiveAreas: string[] = [];
jest.mock('../navigation/communityAreas', () => ({
  isCommunityAreaShown: (area: string) => mockLiveAreas.includes(area),
}));

let mockAuth = { isLoggedIn: true, isProviderProfile: false, isPartner: false, isAdmin: false };
jest.mock('../context/AuthContext', () => ({ useAuth: () => mockAuth }));

jest.mock('../context/LocaleContext', () => {
  const { translate } = jest.requireActual('../i18n');
  const value = {
    t: (key: string, params?: Record<string, unknown>) => translate('en', key, params),
    tEnum: (_n: string, v: unknown) => String(v),
    language: 'en',
  };
  return { useLocale: () => value };
});

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, canGoBack: () => false, goBack: jest.fn() }),
  useRoute: () => ({ name: 'Community', key: 'k', params: undefined }),
}));

const mockAlert = jest.fn();
jest.mock('../services/alert', () => ({ showAlert: (...a: unknown[]) => mockAlert(...a) }));

import CommunityScreen from '../screens/community-screen/containers/CommunityScreen';

beforeEach(() => {
  jest.clearAllMocks();
  takePendingDeepLink();
  mockLiveAreas = ['adoption', 'health', 'forum'];
  mockAuth = { isLoggedIn: true, isProviderProfile: false, isPartner: false, isAdmin: false };
});

describeBothLayouts('CommunityScreen', ({ renderScreen }) => {
  it('shows a card per live area, each a link', () => {
    renderScreen(<CommunityScreen />);

    expect(screen.getByRole('link', { name: 'Adoption' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Health records' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Forum' })).toBeTruthy();
  });

  it('shows health alone in a public build without a support address', () => {
    mockLiveAreas = [];
    renderScreen(<CommunityScreen />);

    expect(screen.getByRole('link', { name: 'Health records' })).toBeTruthy();
    expect(screen.queryByText('Adoption')).toBeNull();
    expect(screen.queryByText('Forum')).toBeNull();
    expect(screen.queryByText('List an animal')).toBeNull();
    expect(screen.queryByText('Start a topic')).toBeNull();
  });

  it('opens an area from its card', () => {
    renderScreen(<CommunityScreen />);

    fireEvent.press(screen.getByRole('link', { name: 'Forum' }));

    expect(mockNavigate).toHaveBeenCalledWith('Forum', undefined);
  });

  it('says it is not available to a business login in such a build', () => {
    mockLiveAreas = [];
    mockAuth = { ...mockAuth, isProviderProfile: true };
    renderScreen(<CommunityScreen />);

    expect(screen.getByText("Community isn't available yet.")).toBeTruthy();
    expect(screen.queryByText('Forum')).toBeNull();
  });

  it('asks a guest to sign in from the health card, then resumes there', () => {
    mockAuth = { ...mockAuth, isLoggedIn: false };
    renderScreen(<CommunityScreen />);

    expect(screen.getByText("Sign in to keep your pets' vet history in one place.")).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Health records'));

    expect(mockNavigate).toHaveBeenCalledWith('Login', expect.anything());
    expect(takePendingDeepLink()).toBe('community/health');
  });

  it('asks a guest to sign in from "List an animal", then resumes on the form', () => {
    mockAuth = { ...mockAuth, isLoggedIn: false };
    renderScreen(<CommunityScreen />);

    fireEvent.press(screen.getByText('List an animal'));

    expect(mockNavigate).toHaveBeenCalledWith('Login', expect.anything());
    expect(takePendingDeepLink()).toBe('community/adoption/new');
  });

  it('gives a business login no health card and a notice on the actions', () => {
    mockAuth = { ...mockAuth, isProviderProfile: true, isPartner: true };
    renderScreen(<CommunityScreen />);

    expect(screen.queryByText('Health records')).toBeNull();
    fireEvent.press(screen.getByText('Start a topic'));

    expect(mockAlert).toHaveBeenCalledWith(
      'A personal account is needed',
      expect.stringContaining('personal account')
    );
    expect(mockNavigate).not.toHaveBeenCalledWith('CreateForumTopic', undefined);
  });

  it('opens the form for a member', () => {
    renderScreen(<CommunityScreen />);

    fireEvent.press(screen.getByText('List an animal'));

    expect(mockNavigate).toHaveBeenCalledWith('CreateAdoptionListing');
  });
});
