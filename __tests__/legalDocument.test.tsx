import React from 'react';
import { screen } from '@testing-library/react-native';
import { describeBothLayouts } from './test-utils';
import { LEGAL_VERSION } from '../services/legal';

/**
 * The Terms and the Privacy Policy as members read them (backend docs/community/foundations.md
 * §6.11): every numbered section, and the support address wherever a section names it.
 */

let mockSupportEmail: string | null = 'help@petbooker.test';
jest.mock('../services/support', () => ({
  get SUPPORT_EMAIL() {
    return mockSupportEmail;
  },
}));

jest.mock('../context/LocaleContext', () => {
  const { translate } = jest.requireActual('../i18n');
  const value = {
    t: (key: string, params?: Record<string, unknown>) => translate('en', key, params),
    language: 'en',
  };
  return { useLocale: () => value };
});

import LegalDocument from '../components/shared/LegalDocument';

beforeEach(() => {
  mockSupportEmail = 'help@petbooker.test';
});

describeBothLayouts('LegalDocument', ({ renderScreen }) => {
  it('shows the Terms in 11 sections, adoption among them', () => {
    renderScreen(<LegalDocument doc="terms" onOpenOther={jest.fn()} />);

    expect(screen.getAllByRole('header')).toHaveLength(11);
    expect(screen.getByText('10. Adoption')).toBeTruthy();
    expect(screen.getByText('11. Changes and contact')).toBeTruthy();
  });

  it('shows the Privacy Policy in 9 sections', () => {
    renderScreen(<LegalDocument doc="privacy" onOpenOther={jest.fn()} />);

    expect(screen.getAllByRole('header')).toHaveLength(9);
  });

  it('names the configured support address where a section asks for it', () => {
    renderScreen(<LegalDocument doc="terms" onOpenOther={jest.fn()} />);

    expect(
      screen.getByText(/report unlawful content to PetBooker support \(help@petbooker\.test\)/)
    ).toBeTruthy();
    expect(screen.queryByText(/\{email\}/)).toBeNull();
  });

  it('points to Help & Support when no address is configured', () => {
    mockSupportEmail = null;
    renderScreen(<LegalDocument doc="privacy" onOpenOther={jest.fn()} />);

    expect(
      screen.getByText(/contact PetBooker support \(Help & Support in Settings\)/)
    ).toBeTruthy();
  });
});

it('is a newer version than the first draft', () => {
  expect(LEGAL_VERSION).not.toBe('2026-10-15-draft');
});
