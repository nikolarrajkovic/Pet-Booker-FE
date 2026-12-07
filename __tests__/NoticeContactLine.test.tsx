import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { withProviders } from './test-utils';

/** The notice contact line (backend docs/community/forum.md §6.4). */

jest.mock('../context/LocaleContext', () => {
  const { translate } = jest.requireActual('../i18n');
  const value = {
    t: (key: string, p?: Record<string, unknown>) => translate('en', key, p),
    language: 'en',
  };
  return { useLocale: () => value };
});
let mockEmail: string | null = null;
jest.mock('../services/support', () => ({
  get SUPPORT_EMAIL() {
    return mockEmail;
  },
}));

import NoticeContactLine from '../components/community/NoticeContactLine';

it('links the support address when the build has one', () => {
  mockEmail = 'help@petbooker.test';
  render(withProviders(<NoticeContactLine />));
  expect(screen.getByText('help@petbooker.test')).toBeTruthy();
  expect(screen.getByText(/Report a problem or a legal notice/)).toBeTruthy();
});

it('renders nothing without an address', () => {
  mockEmail = null;
  render(withProviders(<NoticeContactLine />));
  expect(screen.queryByText(/Report a problem/)).toBeNull();
});
