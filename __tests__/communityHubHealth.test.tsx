import React from 'react';
import { screen } from '@testing-library/react-native';
import { describeBothLayouts } from './test-utils';
import { clearCache } from '../services/cache';
import { PetHealthDueState } from '../services/pet-health-records';

/** The Community hub's health card says what is due next (backend docs/community/foundations.md §6.4). */

// A public build without a support address: adoption and the forum hide, health shows.
jest.mock('../navigation/communityAreas', () => ({
  isCommunityAreaShown: () => false,
}));

let mockProviderProfile = false;
jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    isLoggedIn: true,
    isProviderProfile: mockProviderProfile,
    currentUser: mockProviderProfile ? null : { id: 7 },
  }),
}));

jest.mock('../context/LocaleContext', () => {
  const { translate } = jest.requireActual('../i18n');
  const { pluralForm } = jest.requireActual('../i18n/plural');
  const value = {
    t: (key: string, params?: Record<string, unknown>) => translate('en', key, params),
    tPlural: (n: number, keys: Record<string, string>, params?: Record<string, unknown>) =>
      translate('en', keys[pluralForm('en', n)], { n, count: n, ...params }),
    tEnum: (_n: string, v: number, fallback?: string) => fallback ?? String(v),
    language: 'en',
  };
  return { useLocale: () => value };
});

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn(), canGoBack: () => false, goBack: jest.fn() }),
  useRoute: () => ({ name: 'Community', key: 'k', params: undefined }),
}));

let mockPets: unknown[] = [];
jest.mock('../services/pet-health-records', () => ({
  ...jest.requireActual('../services/pet-health-records'),
  getPetHealthOverview: jest.fn(async () => ({
    today: '2026-12-02',
    dueSoonDays: 7,
    pets: mockPets,
  })),
}));

import CommunityScreen from '../screens/community-screen/containers/CommunityScreen';

beforeEach(() => {
  clearCache();
  mockPets = [];
  mockProviderProfile = false;
});

describeBothLayouts('the hub health card', ({ renderScreen }) => {
  it('names the next due item', async () => {
    mockPets = [
      {
        petId: 4,
        petName: 'Bela',
        recordCount: 2,
        openDueCount: 1,
        overdueCount: 0,
        dueSoonCount: 1,
        nextDue: {
          id: 8,
          type: 2,
          title: 'Rabies',
          occurredOn: '2025-12-05',
          nextDueOn: '2026-12-05',
          dueState: PetHealthDueState.DueSoon,
        },
      },
    ];
    renderScreen(<CommunityScreen />);

    expect(await screen.findByText('Bela: Rabies in 3 days')).toBeTruthy();
  });

  it('says nothing is due when nothing is', async () => {
    renderScreen(<CommunityScreen />);

    expect(await screen.findByText('Nothing due')).toBeTruthy();
  });
});

describeBothLayouts('the hub with health the only area shown', ({ renderScreen }) => {
  it('tells a business login nothing is available yet, rather than showing an empty page', async () => {
    mockProviderProfile = true;
    renderScreen(<CommunityScreen />);

    expect(await screen.findByText("Community isn't available yet.")).toBeTruthy();
    expect(screen.queryByText('Health records')).toBeNull();
  });
});
