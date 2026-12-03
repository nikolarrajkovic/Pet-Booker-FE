import React from 'react';
import { fireEvent, screen } from '@testing-library/react-native';
import { describeBothLayouts, setPlatform } from './test-utils';
import { clearCache } from '../services/cache';
import { PetHealthDueState } from '../services/pet-health-records';

/**
 * The health area's other entry points and its record page (backend
 * docs/community/health-records.md §6.4, §6.7): the My Pets link and delete note, shown only while
 * health is live, and the read-only record detail.
 */

let mockHealthLive = false;
jest.mock('../navigation/communityFeatures', () => ({
  isCommunityLive: (area?: string) =>
    area === 'health' || area === undefined ? mockHealthLive : false,
}));

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({ isProviderProfile: false, isLoggedIn: true, currentUser: { id: 7 } }),
}));
jest.mock('../context/ToastContext', () => ({
  useToast: () => ({ showError: jest.fn(), showSuccess: jest.fn(), showToast: jest.fn() }),
}));

jest.mock('../context/LocaleContext', () => {
  const { translate } = jest.requireActual('../i18n');
  const { pluralForm } = jest.requireActual('../i18n/plural');
  const value = {
    t: (key: string, params?: Record<string, unknown>) => translate('en', key, params),
    tPlural: (n: number, keys: Record<string, string>, params?: Record<string, unknown>) =>
      translate('en', keys[pluralForm('en', n)], { n, count: n, ...params }),
    tEnum: (name: string, v: number, fallback?: string) =>
      name === 'petHealthRecordType'
        ? (['', 'Vet visit', 'Vaccination'][v] ?? '')
        : (fallback ?? String(v)),
    language: 'en',
  };
  return { useLocale: () => value };
});

const mockNavigate = jest.fn();
let mockParams: Record<string, unknown> = {};
jest.mock('@react-navigation/native', () => {
  const React = jest.requireActual('react');
  return {
    ...jest.requireActual('@react-navigation/native'),
    useNavigation: () => ({ navigate: mockNavigate, canGoBack: () => true, goBack: jest.fn() }),
    useRoute: () => ({ name: 'X', key: 'k', params: mockParams }),
    useFocusEffect: (effect: () => void) => React.useEffect(() => effect(), [effect]),
  };
});

jest.mock('../services/pets', () => ({
  ...jest.requireActual('../services/pets'),
  getPets: jest.fn(async () => [
    {
      id: '4',
      name: 'Bela',
      type: 1,
      breed: 'Samoyed',
      sex: 2,
      ageYears: 0,
      weightKg: 0,
      heightCm: 0,
      photoUrl: '',
      photos: [],
    },
  ]),
}));

const mockRecord = {
  id: 8,
  petId: 4,
  petName: 'Bela',
  type: 2,
  occurredOn: '2025-12-05',
  title: 'Rabies',
  productName: 'Nobivac',
  clinic: 'Vet Centar',
  nextDueOn: '2026-12-05',
  dueState: PetHealthDueState.Done,
  followedUpByRecordId: 12,
};
jest.mock('../services/pet-health-records', () => ({
  ...jest.requireActual('../services/pet-health-records'),
  getPetHealthRecord: jest.fn(async () => mockRecord),
  getPetHealthOverview: jest.fn(async () => ({ today: '2026-12-02', dueSoonDays: 7, pets: [] })),
}));

import MyPetsScreen from '../screens/my-pets-screen/containers/MyPetsScreen';
import PetHealthRecordDetailScreen from '../screens/pet-health-record-screen/containers/PetHealthRecordDetailScreen';

beforeEach(() => {
  jest.clearAllMocks();
  clearCache();
  mockHealthLive = false;
  mockParams = {};
});

afterEach(() => setPlatform('web'));

describeBothLayouts('My Pets and health records', ({ renderScreen }) => {
  it('has no health link and says nothing of health while the area is dark', async () => {
    renderScreen(<MyPetsScreen />);

    expect(await screen.findByText('Bela')).toBeTruthy();
    expect(screen.queryByLabelText('Health records for Bela')).toBeNull();

    fireEvent.press(screen.getByLabelText('Delete Bela'));
    expect(screen.queryByText(/Its health records are deleted too/)).toBeNull();
  });

  it('links each pet to its health records once the area is live, and warns on delete', async () => {
    mockHealthLive = true;
    renderScreen(<MyPetsScreen />);

    fireEvent.press(await screen.findByLabelText('Health records for Bela'));
    expect(mockNavigate).toHaveBeenCalledWith('PetHealth', { petId: 4 });

    fireEvent.press(screen.getByLabelText('Delete Bela'));
    expect(screen.getByText(/Its health records are deleted too\./)).toBeTruthy();
  });
});

describeBothLayouts('PetHealthRecordDetailScreen', ({ renderScreen }) => {
  it('shows the record, its details and where its due date was followed up', async () => {
    mockParams = { petId: 4, recordId: 8 };
    renderScreen(<PetHealthRecordDetailScreen />);

    expect(await screen.findByText('Rabies')).toBeTruthy();
    expect(screen.getByText('Bela · Dec 5, 2025')).toBeTruthy();
    expect(screen.getByText('Vaccine')).toBeTruthy();
    expect(screen.getByText('Nobivac')).toBeTruthy();
    expect(screen.getByText('Vet Centar')).toBeTruthy();
    expect(screen.getByText('Done')).toBeTruthy();

    fireEvent.press(screen.getByText('Done — see the follow-up'));
    expect(mockNavigate).toHaveBeenCalledWith('PetHealthRecordDetail', { petId: 4, recordId: 12 });
  });
});
