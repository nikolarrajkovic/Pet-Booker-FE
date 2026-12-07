import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { withProviders } from './test-utils';
import { clearCache } from '../services/cache';
import { ApiError } from '../services/http';
import { COMMUNITY_GUIDELINES_VERSION } from '../services/community-guidelines';

/**
 * The guidelines gate before a first post (backend docs/community/forum.md §4.7, §6.4): only a
 * member who never accepted is stopped; a new version is shown once and blocks nothing.
 */

let mockAuth: any = { currentUser: { id: 7 }, isProviderProfile: false };
jest.mock('../context/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('../context/LocaleContext', () => {
  const { translate } = jest.requireActual('../i18n');
  const value = {
    t: (key: string, p?: Record<string, unknown>) => translate('en', key, p),
    language: 'en',
  };
  return { useLocale: () => value };
});
jest.mock('../context/ToastContext', () => ({
  useToast: () => ({ showSuccess: jest.fn(), showError: jest.fn(), showToast: jest.fn() }),
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn() }),
}));
const mockAlert = jest.fn();
jest.mock('../services/alert', () => ({ showAlert: (...a: unknown[]) => mockAlert(...a) }));
let mockStatus: any;
const mockGet = jest.fn(async () => mockStatus);
const mockAccept = jest.fn(async () => ({
  ...mockStatus,
  mustAccept: false,
  acceptedVersion: COMMUNITY_GUIDELINES_VERSION,
}));
jest.mock('../services/community-guidelines', () => ({
  ...jest.requireActual('../services/community-guidelines'),
  getCommunityGuidelinesStatus: () => mockGet(),
  acceptCommunityGuidelines: () => mockAccept(),
}));

import {
  resetGuidelinesSession,
  useCommunityGuidelinesGate,
} from '../hooks/useCommunityGuidelinesGate';

let result: boolean | undefined;
function Harness() {
  const gate = useCommunityGuidelinesGate();
  return (
    <>
      <TouchableOpacity
        accessibilityRole="button"
        onPress={async () => {
          result = await gate.ensureAccepted();
        }}>
        <Text>Post</Text>
      </TouchableOpacity>
      {gate.modal}
    </>
  );
}

const status = (over: object = {}) => ({
  currentVersion: COMMUNITY_GUIDELINES_VERSION,
  acceptedVersion: null,
  acceptedAt: null,
  mustAccept: true,
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  clearCache();
  resetGuidelinesSession();
  result = undefined;
  mockAuth = { currentUser: { id: 7 }, isProviderProfile: false };
  mockStatus = status();
});

const post = async () => {
  await act(async () => {
    fireEvent.press(screen.getByText('Post'));
  });
};

it("stops a member who never accepted, and accepts the app's own version", async () => {
  render(withProviders(<Harness />));
  await post();
  expect(screen.getByText('Community guidelines')).toBeTruthy();
  expect(screen.getByText('1. Be kind')).toBeTruthy();
  await act(async () => {
    fireEvent.press(screen.getByText('I accept'));
  });
  expect(mockAccept).toHaveBeenCalled();
  await waitFor(() => expect(result).toBe(true));
});

it('does not post when the member closes the guidelines unaccepted', async () => {
  render(withProviders(<Harness />));
  await post();
  await act(async () => {
    fireEvent.press(screen.getByText('Close'));
  });
  expect(result).toBe(false);
  expect(mockAccept).not.toHaveBeenCalled();
});

it('shows a new version once to a member who accepted an earlier one, and never blocks', async () => {
  mockStatus = status({ mustAccept: false, acceptedVersion: '2026-01-01' });
  render(withProviders(<Harness />));
  await post();
  expect(screen.getByText('The community guidelines have been updated.')).toBeTruthy();
  await act(async () => {
    fireEvent.press(screen.getByText('Close'));
  });
  expect(result).toBe(true);

  result = undefined;
  await post();
  expect(screen.queryByText('The community guidelines have been updated.')).toBeNull();
  expect(result).toBe(true);
});

it('shows nothing when the server has a version newer than this build', async () => {
  mockStatus = status({
    mustAccept: false,
    acceptedVersion: '2026-01-01',
    currentVersion: '2099-01-01',
  });
  render(withProviders(<Harness />));
  await post();
  expect(screen.queryByText('Community guidelines')).toBeNull();
  expect(result).toBe(true);
});

it('says the app is out of date when the server refuses its version', async () => {
  mockAccept.mockRejectedValueOnce(
    Object.assign(new ApiError('Outdated', 422), {
      hasCode: (c: string) => c === 'Community_GuidelinesOutdated',
    })
  );
  render(withProviders(<Harness />));
  await post();
  await act(async () => {
    fireEvent.press(screen.getByText('I accept'));
  });
  expect(mockAlert).toHaveBeenCalledWith('Guidelines changed', expect.stringContaining('Update'));
  expect(result).toBe(false);
});

it('lets guests and business logins through without asking', async () => {
  mockAuth = { currentUser: { id: 7 }, isProviderProfile: true };
  render(withProviders(<Harness />));
  await post();
  expect(mockGet).not.toHaveBeenCalled();
  expect(result).toBe(true);
});
