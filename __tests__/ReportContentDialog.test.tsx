import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { withProviders } from './test-utils';
import { ApiError } from '../services/http';

/** Reporting content (backend docs/community/forum.md §6.4). */

jest.mock('../context/LocaleContext', () => {
  const { translate, tEnumLabel } = jest.requireActual('../i18n');
  const value = {
    t: (key: string, params?: Record<string, unknown>) => translate('en', key, params),
    tEnum: (name: string, v: number, fallback?: string) => tEnumLabel('en', name, v, fallback),
    language: 'en',
  };
  return { useLocale: () => value };
});
const mockShowSuccess = jest.fn();
const mockShowError = jest.fn();
jest.mock('../context/ToastContext', () => ({
  useToast: () => ({
    showSuccess: mockShowSuccess,
    showError: mockShowError,
    showToast: jest.fn(),
  }),
}));
const mockReport = jest.fn(async (_input: object) => ({ id: 1 }));
jest.mock('../services/content-reports', () => ({
  ...jest.requireActual('../services/content-reports'),
  reportContent: (input: object) => mockReport(input),
}));

import ReportContentDialog from '../components/community/ReportContentDialog';

const onClose = jest.fn();
const open = (title?: string) =>
  render(
    withProviders(
      <ReportContentDialog visible onClose={onClose} targetType={0} targetId={12} title={title} />
    )
  );

beforeEach(() => jest.clearAllMocks());

it('lists every reason and says the reporter stays anonymous', () => {
  open();
  expect(screen.getByText('Report this post')).toBeTruthy();
  for (const reason of [
    'Spam',
    'Harassment or abuse',
    'Animal cruelty',
    'Selling animals',
    'Dangerous advice',
    'Personal information',
    'Something else',
  ]) {
    expect(screen.getByText(reason)).toBeTruthy();
  }
  expect(screen.getByText(/isn't told who reported them/)).toBeTruthy();
});

it('takes a title for a listing or a member', () => {
  open('Report this listing');
  expect(screen.getByText('Report this listing')).toBeTruthy();
});

it('needs a reason, and details for "Something else"', async () => {
  open();
  fireEvent.press(screen.getByText('Send report'));
  expect(mockReport).not.toHaveBeenCalled();

  fireEvent.press(screen.getByText('Something else'));
  fireEvent.press(screen.getByText('Send report'));
  expect(screen.getByText(/Tell us what is wrong/)).toBeTruthy();
  expect(mockReport).not.toHaveBeenCalled();

  fireEvent.changeText(screen.getByLabelText('Details'), 'It is a sale.');
  await act(async () => {
    fireEvent.press(screen.getByText('Send report'));
  });
  expect(mockReport).toHaveBeenCalledWith({
    targetType: 0,
    targetId: 12,
    reason: 6,
    details: 'It is a sale.',
  });
  expect(mockShowSuccess).toHaveBeenCalledWith('Thanks. A moderator will look at it.');
  expect(onClose).toHaveBeenCalled();
});

it('points a cruelty report to the authorities too', () => {
  open();
  fireEvent.press(screen.getByText('Animal cruelty'));
  expect(screen.getByText(/veterinary inspection or the police/)).toBeTruthy();
});

it("shows the server's refusal and stays open", async () => {
  mockReport.mockRejectedValueOnce(new ApiError("This content can't be reported.", 422));
  open();
  fireEvent.press(screen.getByText('Spam'));
  await act(async () => {
    fireEvent.press(screen.getByText('Send report'));
  });
  expect(mockShowError).toHaveBeenCalledWith("This content can't be reported.");
  expect(onClose).not.toHaveBeenCalled();
});
