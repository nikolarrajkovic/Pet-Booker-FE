import React from 'react';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { describeBothLayouts, setPlatform } from './test-utils';
import { clearCache } from '../services/cache';
import type { UserBlockDto } from '../services/user-blocks';

/** Blocked members (backend docs/community/forum.md §6.3). */

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({ isLoggedIn: true, isProviderProfile: false, currentUser: { id: 7 } }),
}));
jest.mock('../context/LocaleContext', () => {
  const { translate } = jest.requireActual('../i18n');
  const value = {
    t: (key: string, p?: Record<string, unknown>) => translate('en', key, p),
    language: 'en',
  };
  return { useLocale: () => value };
});
const mockShowSuccess = jest.fn();
jest.mock('../context/ToastContext', () => ({
  useToast: () => ({ showSuccess: mockShowSuccess, showError: jest.fn(), showToast: jest.fn() }),
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn(), canGoBack: () => true, goBack: jest.fn() }),
  useRoute: () => ({ name: 'BlockedUsers', key: 'k', params: {} }),
  useFocusEffect: jest.fn(),
}));
type AlertButton = { text: string; onPress?: () => unknown };
const mockAlert = jest.fn((..._a: unknown[]) => undefined);
jest.mock('../services/alert', () => ({ showAlert: (...a: unknown[]) => mockAlert(...a) }));

let mockBlocks: UserBlockDto[] = [];
const mockUnblock = jest.fn(async (_id: number) => undefined);
jest.mock('../services/user-blocks', () => ({
  getBlockedUsersPage: async () => ({
    items: mockBlocks,
    totalItems: mockBlocks.length,
    totalPages: 1,
    currentPage: 1,
    itemsPerPage: 20,
    hasNextPage: false,
  }),
  unblockUser: (id: number) => mockUnblock(id),
}));

import BlockedUsersScreen from '../screens/blocked-users-screen/containers/BlockedUsersScreen';

beforeEach(() => {
  jest.clearAllMocks();
  clearCache();
  mockBlocks = [
    {
      id: 5,
      blockedUserId: 9,
      blockedUser: { id: 9, displayName: 'Marko J.', avatarUrl: null },
      createdAt: '2026-12-04T10:00:00Z',
    },
    { id: 4, blockedUserId: 8, blockedUser: null, createdAt: '2026-12-01T10:00:00Z' },
  ];
});
afterEach(() => setPlatform('web'));

describeBothLayouts('BlockedUsersScreen', ({ renderScreen }) => {
  it('lists the blocked members, a closed account by its placeholder', async () => {
    renderScreen(<BlockedUsersScreen />);
    expect(await screen.findByText('Marko J.')).toBeTruthy();
    expect(screen.getByText('Blocked Dec 4, 2026')).toBeTruthy();
    expect(screen.getByText('Deleted member')).toBeTruthy();
  });

  it('unblocks after a confirmation and drops the row', async () => {
    renderScreen(<BlockedUsersScreen />);
    await screen.findByText('Marko J.');

    fireEvent.press(screen.getByLabelText('Unblock: Marko J.'));
    expect(mockAlert.mock.calls[0][0]).toBe('Unblock Marko J.?');
    const buttons = mockAlert.mock.calls[0][2] as AlertButton[];
    await act(async () => {
      await buttons.find((b) => b.text === 'Unblock')!.onPress!();
    });

    expect(mockUnblock).toHaveBeenCalledWith(5);
    expect(mockShowSuccess).toHaveBeenCalledWith('Unblocked');
    expect(screen.queryByText('Marko J.')).toBeNull();
  });

  it('says when nobody is blocked', async () => {
    mockBlocks = [];
    renderScreen(<BlockedUsersScreen />);
    expect(await screen.findByText("You haven't blocked anyone.")).toBeTruthy();
  });
});
