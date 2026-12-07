import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { getStateFromPath } from '@react-navigation/native';
import { withProviders } from './test-utils';
import { linking } from '../navigation/linking';
import { isGuestPath } from '../navigation/pendingDeepLink';

/** Blocking from a post or a listing (backend docs/community/forum.md §6.4), and its screen's URL. */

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
type AlertButton = { text: string; onPress?: () => unknown };
const mockAlert = jest.fn((..._a: unknown[]) => undefined);
jest.mock('../services/alert', () => ({ showAlert: (...a: unknown[]) => mockAlert(...a) }));
const mockBlock = jest.fn(async (_id: number) => ({ id: 1 }));
jest.mock('../services/user-blocks', () => ({ blockUser: (id: number) => mockBlock(id) }));

import { useBlockUser } from '../hooks/useBlockUser';

let outcome: boolean | undefined;
function Harness() {
  const block = useBlockUser();
  return (
    <TouchableOpacity
      accessibilityRole="button"
      onPress={async () => {
        outcome = await block({ id: 9, displayName: 'Marko J.' });
      }}>
      <Text>Block</Text>
    </TouchableOpacity>
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  outcome = undefined;
});

const press = async (text: string) => {
  const buttons = mockAlert.mock.calls.at(-1)![2] as AlertButton[];
  await act(async () => {
    await buttons.find((b) => b.text === text)!.onPress!();
  });
};

it('says what a block does, then blocks', async () => {
  render(withProviders(<Harness />));
  fireEvent.press(screen.getByText('Block'));
  expect(mockAlert.mock.calls[0][0]).toBe('Block Marko J.?');
  expect(mockAlert.mock.calls[0][1]).toContain("They aren't told");
  await press('Block');
  expect(mockBlock).toHaveBeenCalledWith(9);
  expect(mockShowSuccess).toHaveBeenCalledWith('Blocked');
  expect(outcome).toBe(true);
});

it('does nothing when cancelled', async () => {
  render(withProviders(<Harness />));
  fireEvent.press(screen.getByText('Block'));
  await press('Cancel');
  expect(mockBlock).not.toHaveBeenCalled();
  expect(outcome).toBe(false);
});

it('opens Blocked members at settings/blocked-users, signed in only', () => {
  const state = getStateFromPath('settings/blocked-users', linking.config!) as any;
  expect(state.routes.at(-1).name).toBe('BlockedUsers');
  expect(isGuestPath('settings/blocked-users')).toBe(false);
});

it('opens the reports queue at admin/reports', () => {
  const state = getStateFromPath('admin/reports', linking.config!) as any;
  expect(state.routes.at(-1).name).toBe('AdminContentReports');
});
