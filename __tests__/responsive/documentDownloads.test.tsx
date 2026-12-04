import React from 'react';
import { Linking } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';
import { renderDesktop, renderMobile, setPlatform } from '../test-utils';
import type { AdoptionAgreementInfo } from '../../services/adoption-agreement';

/**
 * B21 (WEB_LAYOUT.md): a document download is a real link on the web (its address on hover, a
 * new tab with Ctrl/Cmd-click), and a plain click opens it through `Linking` rather than
 * navigating the app away. On a phone a press opens it through `Linking`.
 */

jest.mock('../../context/LocaleContext', () => {
  const { translate } = jest.requireActual('../../i18n');
  return {
    useLocale: () => ({
      t: (key: string, params?: Record<string, unknown>) => translate('en', key, params),
      language: 'en',
    }),
  };
});

import AdoptionAgreementDownloads from '../../components/shared/AdoptionAgreementDownloads';

const INFO: AdoptionAgreementInfo = {
  version: '2026-12-01',
  effectiveOn: '2026-12-01',
  isDraft: false,
  published: true,
  prevailingLanguage: 'sr',
  files: [],
};
const URL = 'http://api.test/api/adoption-agreement?lang=en&format=pdf';

beforeEach(() => {
  process.env.EXPO_PUBLIC_API_BASE_URL = 'http://api.test';
  jest.restoreAllMocks();
  jest.clearAllMocks();
});
afterEach(() => setPlatform('web'));

it('web: the download is a link to the file, and a plain click opens it without navigating', () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  renderDesktop(<AdoptionAgreementDownloads info={INFO} language="en" />);

  const link = screen.getByRole('link', { name: 'Download the agreement as PDF, English' });
  // The address rides on the pressable itself (react-native-web renders it as the anchor's href).
  expect(screen.UNSAFE_getByProps({ href: URL })).toBeTruthy();

  const preventDefault = jest.fn();
  fireEvent.press(link, { preventDefault, metaKey: false, ctrlKey: false, shiftKey: false });
  expect(preventDefault).toHaveBeenCalled();
  expect(open).toHaveBeenCalledWith(URL);
});

it('web: a Ctrl-click is left to the browser (a new tab)', () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  renderDesktop(<AdoptionAgreementDownloads info={INFO} language="en" />);

  fireEvent.press(screen.getByLabelText('Download the agreement as PDF, English'), {
    preventDefault: jest.fn(),
    ctrlKey: true,
  });
  expect(open).not.toHaveBeenCalled();
});

it('phone: a press opens the file through Linking', () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  renderMobile(<AdoptionAgreementDownloads info={INFO} language="en" />);
  setPlatform('ios');

  fireEvent.press(screen.getByLabelText('Download the agreement as PDF, English'));
  expect(open).toHaveBeenCalledWith(URL);
});
