import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { describeBothLayouts, setPlatform } from './test-utils';
import { clearCache } from '../services/cache';
import { PetHealthDueState, type PetHealthOverviewDto } from '../services/pet-health-records';

/**
 * The health records home and a pet's timeline (backend docs/community/health-records.md §6.3,
 * §6.5), on both layouts.
 */

let mockAuth = { isProviderProfile: false, isLoggedIn: true, currentUser: { id: 7 } };
jest.mock('../context/AuthContext', () => ({ useAuth: () => mockAuth }));

jest.mock('../context/LocaleContext', () => {
  const { translate } = jest.requireActual('../i18n');
  const { pluralForm } = jest.requireActual('../i18n/plural');
  const value = {
    t: (key: string, params?: Record<string, unknown>) => translate('en', key, params),
    tPlural: (n: number, keys: Record<string, string>, params?: Record<string, unknown>) =>
      translate('en', keys[pluralForm('en', n)], { n, count: n, ...params }),
    tEnum: (name: string, v: number, fallback?: string) =>
      name === 'petHealthRecordType'
        ? (['', 'Vet visit', 'Vaccination', 'Deworming'][v] ?? fallback ?? '')
        : name === 'petSpeciesType'
          ? (({ 1: 'Dog', 2: 'Cat' } as Record<number, string>)[v] ?? fallback ?? '')
          : (fallback ?? String(v)),
    language: 'en',
  };
  return { useLocale: () => value };
});

const mockNavigate = jest.fn();
let mockParams: Record<string, unknown> = {};
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({
    navigate: mockNavigate,
    canGoBack: () => true,
    goBack: jest.fn(),
    popTo: jest.fn(),
  }),
  useRoute: () => ({ name: 'PetHealth', key: 'k', params: mockParams }),
  useFocusEffect: jest.fn(),
}));

const OVERVIEW: PetHealthOverviewDto = {
  today: '2026-12-02',
  dueSoonDays: 7,
  pets: [
    {
      petId: 4,
      petName: 'Bela',
      petType: 1,
      recordCount: 3,
      openDueCount: 1,
      overdueCount: 0,
      dueSoonCount: 1,
      lastRecord: { id: 9, type: 1, title: 'Limping', occurredOn: '2026-11-20', dueState: 0 },
      nextDue: {
        id: 8,
        type: 2,
        title: 'Rabies',
        occurredOn: '2025-12-05',
        nextDueOn: '2026-12-05',
        dueState: PetHealthDueState.DueSoon,
      },
    },
    {
      petId: 5,
      petName: 'Coko',
      petType: 64,
      petSpeciesDetail: 'Dwarf rabbit',
      recordCount: 0,
      openDueCount: 0,
      overdueCount: 0,
      dueSoonCount: 0,
      adoptedAt: '2026-11-15T10:00:00Z',
    },
  ],
};

const mockGetOverview = jest.fn(async () => OVERVIEW);
const mockGetPage = jest.fn(async (..._a: unknown[]) => ({
  items: [
    {
      id: 9,
      petId: 4,
      petName: 'Bela',
      type: 1,
      occurredOn: '2026-11-20',
      title: 'Limping',
      dueState: 0,
    },
    {
      id: 8,
      petId: 4,
      petName: 'Bela',
      type: 2,
      occurredOn: '2026-10-05',
      title: 'Rabies',
      nextDueOn: '2026-12-05',
      dueState: PetHealthDueState.DueSoon,
    },
  ],
  totalItems: 2,
  totalPages: 1,
  currentPage: 1,
  itemsPerPage: 20,
  hasNextPage: false,
}));
jest.mock('../services/pet-health-records', () => ({
  ...jest.requireActual('../services/pet-health-records'),
  getPetHealthOverview: () => mockGetOverview(),
  getPetHealthRecordsPage: (...a: unknown[]) => mockGetPage(...a),
}));

import HealthRecordsScreen from '../screens/health-records-screen/containers/HealthRecordsScreen';
import PetHealthScreen from '../screens/pet-health-screen/containers/PetHealthScreen';

beforeEach(() => {
  jest.clearAllMocks();
  clearCache();
  mockAuth = { isProviderProfile: false, isLoggedIn: true, currentUser: { id: 7 } };
  mockParams = { petId: 4 };
  mockGetOverview.mockImplementation(async () => OVERVIEW);
});

afterEach(() => setPlatform('web'));

describeBothLayouts('HealthRecordsScreen', ({ renderScreen }) => {
  it('shows each pet with what is due next and its last record', async () => {
    renderScreen(<HealthRecordsScreen />);

    expect(await screen.findByText('Bela')).toBeTruthy();
    expect(screen.getByText('Next: Rabies · Dec 5, 2026')).toBeTruthy();
    expect(screen.getByText('Due soon')).toBeTruthy();
    expect(screen.getByText('Last: Limping · Nov 20, 2026')).toBeTruthy();
    expect(screen.getByText('3 records')).toBeTruthy();
  });

  it('shows an adopted pet as moved to a new home, with no due chips', async () => {
    renderScreen(<HealthRecordsScreen />);

    expect(await screen.findByText('Coko')).toBeTruthy();
    expect(screen.getByText('Dwarf rabbit')).toBeTruthy();
    expect(screen.getByText('New home since Nov 15, 2026')).toBeTruthy();
  });

  it("opens a pet's timeline from its card", async () => {
    renderScreen(<HealthRecordsScreen />);

    fireEvent.press(await screen.findByRole('link', { name: 'Health records: Bela' }));

    expect(mockNavigate).toHaveBeenCalledWith('PetHealth', { petId: 4 });
  });

  it('adds a record for a pet from under its card', async () => {
    renderScreen(<HealthRecordsScreen />);

    fireEvent.press(await screen.findByText('Add a record for Bela'));

    expect(mockNavigate).toHaveBeenCalledWith('AddPetHealthRecord', { petId: 4 });
  });

  it('goes straight to the form when there is only one pet', async () => {
    mockGetOverview.mockImplementation(async () => ({ ...OVERVIEW, pets: [OVERVIEW.pets[0]] }));
    renderScreen(<HealthRecordsScreen />);
    await screen.findByText('Bela');

    fireEvent.press(screen.getByRole('button', { name: 'Add record' }));

    expect(mockNavigate).toHaveBeenCalledWith('AddPetHealthRecord', { petId: 4 });
  });

  it('links the privacy note to the Privacy Policy', async () => {
    renderScreen(<HealthRecordsScreen />);

    fireEvent.press(await screen.findByText('How we handle them'));

    expect(mockNavigate).toHaveBeenCalledWith('Legal', { doc: 'privacy' });
  });

  it('asks to add a pet when there are none', async () => {
    mockGetOverview.mockImplementation(async () => ({ ...OVERVIEW, pets: [] }));
    renderScreen(<HealthRecordsScreen />);

    expect(await screen.findByText('Add a pet first')).toBeTruthy();
    fireEvent.press(screen.getByText('Add a pet'));
    expect(mockNavigate).toHaveBeenCalledWith('AddPet', { goBackOnSave: true });
  });

  it('tells a business login that health records need a personal account', () => {
    mockAuth = { ...mockAuth, isProviderProfile: true };
    renderScreen(<HealthRecordsScreen />);

    expect(screen.getByText('Health records need a personal account.')).toBeTruthy();
    expect(mockGetOverview).not.toHaveBeenCalled();
  });
});

describeBothLayouts('PetHealthScreen', ({ renderScreen, isWeb }) => {
  it("lists the pet's records by month, newest first", async () => {
    renderScreen(<PetHealthScreen />);

    expect(await screen.findByText('Limping')).toBeTruthy();
    expect(screen.getByText('Nov 2026')).toBeTruthy();
    expect(screen.getByText('Oct 2026')).toBeTruthy();
    expect(mockGetPage).toHaveBeenCalledWith(
      expect.objectContaining({ petId: 4, sort: 'Newest', openDue: undefined, page: 1 })
    );
  });

  it('adds a record for this pet', async () => {
    renderScreen(<PetHealthScreen />);
    await screen.findByText('Limping');

    fireEvent.press(screen.getByRole('button', { name: 'Add record' }));

    expect(mockNavigate).toHaveBeenCalledWith('AddPetHealthRecord', { petId: 4 });
  });

  it('asks for open due items, soonest first, on the Due tab', async () => {
    renderScreen(<PetHealthScreen />);
    await screen.findByText('Limping');

    fireEvent.press(screen.getByText('Due'));

    await waitFor(() =>
      expect(mockGetPage).toHaveBeenLastCalledWith(
        expect.objectContaining({ petId: 4, openDue: true, sort: 'DueSoonest' })
      )
    );
  });

  // The web menu is a popover placed by measuring the DOM, which jest has none of; the phone
  // sheet runs the same options.
  (isWeb ? it.skip : it)('filters by kind of record', async () => {
    renderScreen(<PetHealthScreen />);
    await screen.findByText('Limping');

    fireEvent.press(screen.getByLabelText('All types'));
    fireEvent.press(await screen.findByText('Vaccination'));

    await waitFor(() =>
      expect(mockGetPage).toHaveBeenLastCalledWith(expect.objectContaining({ type: 2 }))
    );
  });

  it("says when a pet isn't the caller's", async () => {
    mockParams = { petId: 99 };
    renderScreen(<PetHealthScreen />);

    expect(await screen.findByText("This pet isn't in your health records.")).toBeTruthy();
  });

  it("notes that an adopted pet's reminders are off", async () => {
    mockParams = { petId: 5 };
    renderScreen(<PetHealthScreen />);

    expect(
      await screen.findByText(
        'Coko has had a new home since Nov 15, 2026. Reminders for this pet are off.'
      )
    ).toBeTruthy();
  });
});
