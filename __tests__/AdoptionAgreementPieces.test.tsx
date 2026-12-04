import React from 'react';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { describeBothLayouts, setPlatform } from './test-utils';
import { clearCache } from '../services/cache';
import type { AdoptionAgreementInfo } from '../services/adoption-agreement';

/**
 * The consent box and the cards the adoption screens place (backend
 * docs/community/adoption-agreement.md §6.4): both read `/info` themselves, and the downloads and
 * the box appear only once a version is published.
 */

jest.mock('../context/LocaleContext', () => {
  const { translate } = jest.requireActual('../i18n');
  return {
    useLocale: () => ({
      t: (key: string, params?: Record<string, unknown>) => translate('en', key, params),
      language: 'en',
    }),
  };
});

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, setParams: jest.fn(), canGoBack: () => true }),
  useFocusEffect: jest.fn(),
}));

const PUBLISHED: AdoptionAgreementInfo = {
  version: '2026-12-01',
  effectiveOn: '2026-12-01',
  isDraft: false,
  published: true,
  prevailingLanguage: 'sr',
  files: [],
};
const UNPUBLISHED: AdoptionAgreementInfo = {
  ...PUBLISHED,
  version: null,
  effectiveOn: null,
  published: false,
};
let mockInfo: () => Promise<AdoptionAgreementInfo> = async () => PUBLISHED;
jest.mock('../services/adoption-agreement', () => ({
  ...jest.requireActual('../services/adoption-agreement'),
  getAdoptionAgreementInfo: () => mockInfo(),
}));

import AdoptionAgreementConsent from '../components/shared/AdoptionAgreementConsent';
import AdoptionAgreementCard from '../components/shared/AdoptionAgreementCard';

beforeEach(() => {
  jest.clearAllMocks();
  clearCache();
  process.env.EXPO_PUBLIC_API_BASE_URL = 'http://api.test';
  mockInfo = async () => PUBLISHED;
});

afterEach(() => setPlatform('web'));

describeBothLayouts('AdoptionAgreementConsent', ({ renderScreen }) => {
  it('asks to be willing to sign once the agreement is published', async () => {
    const onToggle = jest.fn();
    renderScreen(<AdoptionAgreementConsent checked={false} onToggle={onToggle} error="Required" />);

    const box = await screen.findByRole('checkbox');
    expect(box.props.accessibilityLabel).toBe(
      'I know PetBooker recommends signing the Responsible Adoption Agreement and I am willing to sign it at the handover.'
    );
    expect(screen.getByText('Required')).toBeTruthy();
    fireEvent.press(box);
    expect(onToggle).toHaveBeenCalledWith(true);
  });

  it('opens the agreement over the form from its name', async () => {
    renderScreen(<AdoptionAgreementConsent checked onToggle={jest.fn()} />);

    fireEvent.press(await screen.findByText('Responsible Adoption Agreement'));

    expect((await screen.findAllByText('What it covers')).length).toBeGreaterThan(0);
    expect(screen.getByLabelText('Close')).toBeTruthy();
  });

  it('renders nothing while unpublished, loading or failed', async () => {
    mockInfo = async () => UNPUBLISHED;
    const { unmount } = renderScreen(
      <AdoptionAgreementConsent checked={false} onToggle={jest.fn()} />
    );
    expect(screen.queryByRole('checkbox')).toBeNull();
    await act(async () => {});
    expect(screen.queryByRole('checkbox')).toBeNull();
    unmount();

    clearCache();
    mockInfo = async () => {
      throw new Error('offline');
    };
    renderScreen(<AdoptionAgreementConsent checked={false} onToggle={jest.fn()} />);
    await act(async () => {});
    expect(screen.queryByRole('checkbox')).toBeNull();
  });
});

describeBothLayouts('AdoptionAgreementCard', ({ renderScreen }) => {
  it('list: one link to the page, saying it is coming while unpublished', async () => {
    mockInfo = async () => UNPUBLISHED;
    renderScreen(<AdoptionAgreementCard variant="list" />);

    expect(
      await screen.findByText('The template is being finalised and will be available here soon.')
    ).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
    fireEvent.press(screen.getByRole('link'));
    expect(mockNavigate).toHaveBeenCalledWith('AdoptionAgreement', { lang: 'en' });
  });

  it('handover: downloads in the app language once published, documents and trial either way', async () => {
    renderScreen(<AdoptionAgreementCard variant="handover" />);

    expect(await screen.findByText(/printing two copies/)).toBeTruthy();
    expect(screen.getByLabelText('Download the agreement as PDF, English')).toBeTruthy();
    expect(screen.getByText('Bring the pet passport and any vet records.')).toBeTruthy();
  });

  it('handover: no print instructions or downloads while unpublished', async () => {
    mockInfo = async () => UNPUBLISHED;
    renderScreen(<AdoptionAgreementCard variant="handover" />);

    expect(await screen.findByText('Bring the pet passport and any vet records.')).toBeTruthy();
    expect(screen.queryByText(/printing two copies/)).toBeNull();
    expect(screen.queryByText('Download PDF')).toBeNull();
  });

  it('completed: the adopter gets the four duties, the giver a thank-you', async () => {
    const { unmount } = renderScreen(<AdoptionAgreementCard variant="completed" role="adopter" />);
    expect(await screen.findByText('Congratulations on your new pet! Remember:')).toBeTruthy();
    expect(
      screen.getByText('If you signed the agreement, keep your copy somewhere safe.')
    ).toBeTruthy();
    expect(screen.getByText(/rabies vaccination every year/)).toBeTruthy();
    unmount();

    renderScreen(<AdoptionAgreementCard variant="completed" role="giver" />);
    expect(await screen.findByText(/Thank you for finding this animal a home/)).toBeTruthy();
    expect(screen.queryByText(/rabies vaccination every year/)).toBeNull();
  });

  it('listing: read and download once published, what it covers otherwise', async () => {
    const { unmount } = renderScreen(<AdoptionAgreementCard variant="listing" />);
    expect(await screen.findByText('Read and download')).toBeTruthy();
    unmount();

    clearCache();
    mockInfo = async () => UNPUBLISHED;
    renderScreen(<AdoptionAgreementCard variant="listing" />);
    expect(await screen.findByText('What it covers')).toBeTruthy();
    expect(screen.queryByText('Read and download')).toBeNull();
  });
});
