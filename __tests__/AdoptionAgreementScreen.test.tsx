import React from 'react';
import { Linking } from 'react-native';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { describeBothLayouts, setPlatform } from './test-utils';
import { clearCache } from '../services/cache';
import type { AdoptionAgreementInfo } from '../services/adoption-agreement';

/**
 * The adoption agreement page (backend docs/community/adoption-agreement.md §6.5, §7.3): the text
 * always, the downloads only once a version is published.
 */

let mockLanguage = 'sr';
jest.mock('../context/LocaleContext', () => {
  const { translate } = jest.requireActual('../i18n');
  return {
    useLocale: () => ({
      t: (key: string, params?: Record<string, unknown>) => translate('en', key, params),
      language: mockLanguage,
    }),
  };
});

let mockSupportEmail: string | null = null;
jest.mock('../services/support', () => ({
  get SUPPORT_EMAIL() {
    return mockSupportEmail;
  },
  emailSupport: jest.fn(),
}));

const mockNavigate = jest.fn();
const mockSetParams = jest.fn();
let mockParams: Record<string, unknown> = {};
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({
    navigate: mockNavigate,
    setParams: mockSetParams,
    canGoBack: () => false,
    goBack: jest.fn(),
  }),
  useRoute: () => ({ name: 'AdoptionAgreement', key: 'k', params: mockParams }),
  useFocusEffect: jest.fn(),
}));

const PUBLISHED: AdoptionAgreementInfo = {
  version: '2026-12-01',
  effectiveOn: '2026-12-01',
  isDraft: false,
  published: true,
  prevailingLanguage: 'sr',
  files: [
    { language: 'sr', format: 'pdf', fileName: 'Ugovor.pdf', sizeBytes: 184320 },
    { language: 'sr', format: 'docx', fileName: 'Ugovor.docx', sizeBytes: 40960 },
  ],
};
let mockInfo: () => Promise<AdoptionAgreementInfo> = async () => PUBLISHED;
jest.mock('../services/adoption-agreement', () => ({
  ...jest.requireActual('../services/adoption-agreement'),
  getAdoptionAgreementInfo: () => mockInfo(),
}));

import AdoptionAgreementScreen from '../screens/adoption-agreement-screen/containers/AdoptionAgreementScreen';

beforeEach(() => {
  jest.clearAllMocks();
  clearCache();
  process.env.EXPO_PUBLIC_API_BASE_URL = 'http://api.test';
  mockLanguage = 'sr';
  mockSupportEmail = null;
  mockParams = {};
  mockInfo = async () => PUBLISHED;
});

afterEach(() => setPlatform('web'));

describeBothLayouts('AdoptionAgreementScreen', ({ renderScreen }) => {
  it('shows the text in seven sections, the version and the downloads in the app language', async () => {
    renderScreen(<AdoptionAgreementScreen />);

    expect(await screen.findByText('Version of December 1, 2026')).toBeTruthy();
    for (const title of ['What it is', 'What it covers', 'How to use it', "PetBooker's role"]) {
      expect(screen.getByText(title)).toBeTruthy();
    }
    expect(screen.getByRole('button', { name: 'Srpski' }).props.accessibilityState).toMatchObject({
      selected: true,
    });
    // The downloads come after the lead and again, compact, at the end.
    expect(screen.getAllByText('To print and sign · 180 KB')).toHaveLength(2);
  });

  it('opens the PDF in the chosen language through the browser', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    renderScreen(<AdoptionAgreementScreen />);

    fireEvent.press((await screen.findAllByLabelText('Download the agreement as PDF, Srpski'))[0]);

    await waitFor(() =>
      expect(open).toHaveBeenCalledWith('http://api.test/api/adoption-agreement?lang=sr&format=pdf')
    );
  });

  it('keeps a language change in the address', async () => {
    renderScreen(<AdoptionAgreementScreen />);

    fireEvent.press(await screen.findByRole('button', { name: 'Русский' }));

    expect(mockSetParams).toHaveBeenCalledWith({ lang: 'ru' });
  });

  it('reads the language from the address first', async () => {
    mockParams = { lang: 'ru' };
    renderScreen(<AdoptionAgreementScreen />);

    expect(
      (await screen.findAllByLabelText('Download the agreement as PDF, Русский')).length
    ).toBeGreaterThan(0);
  });

  it('marks a draft', async () => {
    mockInfo = async () => ({ ...PUBLISHED, isDraft: true });
    renderScreen(<AdoptionAgreementScreen />);

    expect(
      await screen.findByText('Draft for testing: a lawyer is still reviewing this template.')
    ).toBeTruthy();
    expect(screen.getByText('Draft of December 1, 2026')).toBeTruthy();
  });

  it('offers no download while nothing is published, and says it is coming', async () => {
    mockInfo = async () => ({
      version: null,
      effectiveOn: null,
      isDraft: false,
      published: false,
      prevailingLanguage: 'sr',
      files: [],
    });
    renderScreen(<AdoptionAgreementScreen />);

    expect(
      await screen.findByText('The template is being finalised and will be available here soon.')
    ).toBeTruthy();
    expect(screen.queryByText('Download PDF')).toBeNull();
    expect(screen.getByText('What it is')).toBeTruthy();
  });

  it('offers no download while loading, and a retry when the check failed', async () => {
    let fail = true;
    mockInfo = async () => {
      if (fail) throw new Error('offline');
      return PUBLISHED;
    };
    renderScreen(<AdoptionAgreementScreen />);

    expect(screen.queryByText('Download PDF')).toBeNull();
    expect(
      await screen.findByText("We couldn't check whether the template is available.")
    ).toBeTruthy();

    fail = false;
    fireEvent.press(screen.getByText('Try again'));

    expect((await screen.findAllByText('Download PDF')).length).toBeGreaterThan(0);
  });

  it('goes up to the Community hub when opened cold', async () => {
    renderScreen(<AdoptionAgreementScreen />);
    await screen.findByText('What it is');

    fireEvent.press(screen.getAllByLabelText('Back')[0]);

    expect(mockNavigate).toHaveBeenCalledWith('MainTabs', { screen: 'Community' });
  });

  it('shows the contact line only when a support address is set', async () => {
    const { unmount } = renderScreen(<AdoptionAgreementScreen />);
    await screen.findByText('What it is');
    expect(screen.queryByText(/Questions about this template/)).toBeNull();
    unmount();

    mockSupportEmail = 'help@petbooker.test';
    renderScreen(<AdoptionAgreementScreen />);
    expect(await screen.findByText('help@petbooker.test')).toBeTruthy();
  });
});
