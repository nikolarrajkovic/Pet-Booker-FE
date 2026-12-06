import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { withProviders } from './test-utils';
import { listingFixture } from './adoptionFixtures';

/** An admin's panel on someone else's listing (backend docs/community/adoption-frontend.md §6.3.2). */

jest.mock('../context/LocaleContext', () => {
  const { translate, tEnumLabel } = jest.requireActual('../i18n');
  const value = {
    t: (key: string, params?: Record<string, unknown>) => translate('en', key, params),
    tEnum: (name: string, v: number, fallback?: string) => tEnumLabel('en', name, v, fallback),
    language: 'en',
  };
  return { useLocale: () => value };
});
jest.mock('../context/ToastContext', () => ({
  useToast: () => ({ showError: jest.fn(), showSuccess: jest.fn(), showToast: jest.fn() }),
}));
const mockApprove = jest.fn(async (_id: number) => undefined);
jest.mock('../services/admin', () => ({
  ...jest.requireActual('../services/admin'),
  approveAdoptionListing: (id: number) => mockApprove(id),
  declineAdoptionListing: jest.fn(async () => undefined),
}));

import AdminListingPanel from '../screens/adoption-screen/components/AdminListingPanel';

const onChanged = jest.fn();
const renderPanel = (over: Parameters<typeof listingFixture>[0] = {}) =>
  render(withProviders(<AdminListingPanel listing={listingFixture(over)} onChanged={onChanged} />));

beforeEach(() => jest.clearAllMocks());

it('shows a pending listing with its flags, made by an admin, and both decisions', async () => {
  renderPanel({ approvalStatus: 0, moderationFlags: 1 | 4, createdByAdminUserId: 1 });

  expect(screen.getByText('Pending')).toBeTruthy();
  expect(screen.getByText('Sale terms')).toBeTruthy();
  expect(screen.getByText('Exotic species')).toBeTruthy();
  expect(screen.getByText('Created by an admin for this member.')).toBeTruthy();
  await act(async () => {
    fireEvent.press(screen.getByText('Approve'));
  });
  expect(mockApprove).toHaveBeenCalledWith(12);
  expect(onChanged).toHaveBeenCalled();
});

it('offers only Decline on an approved listing', () => {
  renderPanel();

  expect(screen.queryByText('Approve')).toBeNull();
  fireEvent.press(screen.getByText('Decline'));
  expect(screen.getByText('Decline this listing?')).toBeTruthy();
});

it('shows a taken-down listing with its date and nothing to do', () => {
  renderPanel({
    approvalStatus: 2,
    takenDown: true,
    takenDownAt: '2026-12-04T10:00:00Z',
    declineReason: 'Sells animals',
  });

  expect(screen.getByText('Taken down on Dec 4, 2026')).toBeTruthy();
  expect(screen.getByText('Decline reason: Sells animals')).toBeTruthy();
  expect(screen.queryByText('Approve')).toBeNull();
  expect(screen.queryByText('Decline')).toBeNull();
});
