import React from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { describeBothLayouts, renderDesktop, setPlatform } from './test-utils';
import { clearCache } from '../services/cache';
import type {
  CommunityGivingDto,
  CommunityGivingEntryDto,
  CommunityGivingEntryWrite,
} from '../services/community-giving';

/**
 * The giving pledge in the app (FE-G1; backend docs/community/fostering.md §4): the card, which is
 * there only while the server shows the pledge; the public page; and the admins' ledger, with its
 * form, edit and remove.
 */

jest.mock('../context/LocaleContext', () => {
  const { translate, tEnumLabel } = jest.requireActual('../i18n');
  const { pluralForm } = jest.requireActual('../i18n/plural');
  const value = {
    t: (key: string, params?: Record<string, unknown>) => translate('en', key, params),
    tPlural: (n: number, keys: Record<string, string>, params?: Record<string, unknown>) =>
      translate('en', keys[pluralForm('en', n)], { n, count: n, ...params }),
    tEnum: (name: string, v: number, fallback?: string) => tEnumLabel('en', name, v, fallback),
    language: 'en',
  };
  return { useLocale: () => value };
});
const mockShowError = jest.fn();
const mockShowSuccess = jest.fn();
jest.mock('../context/ToastContext', () => ({
  useToast: () => ({
    showError: mockShowError,
    showSuccess: mockShowSuccess,
    showToast: jest.fn(),
  }),
}));
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({
    navigate: mockNavigate,
    canGoBack: () => true,
    goBack: jest.fn(),
    popTo: jest.fn(),
    setParams: jest.fn(),
  }),
  useRoute: () => ({ key: 'k', name: 'CommunityGiving', params: {} }),
  useFocusEffect: jest.fn(),
}));
// The calendar is its own component with its own tests: here a button picks a day three days ago.
jest.mock('../components/shared/DatePicker', () => {
  const { Pressable, Text } = require('react-native');
  return {
    __esModule: true,
    default: ({ onChange }: { onChange: (d: Date) => void }) => (
      <Pressable onPress={() => onChange(new Date(Date.now() - 3 * 86_400_000))}>
        <Text>pick-a-day</Text>
      </Pressable>
    ),
  };
});
type AlertButton = { text: string; style?: string; onPress?: () => unknown };
const mockAlert = jest.fn((..._a: unknown[]) => undefined);
jest.mock('../services/alert', () => ({ showAlert: (...a: unknown[]) => mockAlert(...a) }));

const HIDDEN: CommunityGivingDto = {
  shown: false,
  percentOfRevenue: null,
  since: null,
  totalGiven: 0,
  entryCount: 0,
  currency: 'RSD',
  byPurpose: [],
  latest: [],
};
const SHOWN: CommunityGivingDto = {
  shown: true,
  percentOfRevenue: 5,
  since: '2026-11-01',
  totalGiven: 55000,
  entryCount: 2,
  currency: 'RSD',
  byPurpose: [
    { purpose: 0, total: 40000, count: 1 },
    { purpose: 1, total: 15000, count: 1 },
  ],
  latest: [
    {
      id: 2,
      givenOn: '2026-12-01',
      organisationName: 'Udruženje Šapa',
      amount: 15000,
      purpose: 1,
      note: 'Food for the winter',
    },
    {
      id: 1,
      givenOn: '2026-11-10',
      organisationName: 'Prihvatilište Novi Sad',
      amount: 40000,
      purpose: 0,
      note: null,
    },
  ],
};
let mockPublic: CommunityGivingDto = HIDDEN;
let mockRows: CommunityGivingEntryDto[] = [];
const mockCreate = jest.fn(async (body: CommunityGivingEntryWrite) => ({
  id: 9,
  ...body,
  createdByUserId: 1,
  createdAt: '',
  updatedAt: '',
}));
const mockUpdate = jest.fn(async (id: number, body: CommunityGivingEntryWrite) => ({
  id,
  ...body,
  createdByUserId: 1,
  createdAt: '',
  updatedAt: '',
}));
const mockDelete = jest.fn(async (_id: number) => undefined);
jest.mock('../services/community-giving', () => ({
  ...jest.requireActual('../services/community-giving'),
  getCommunityGiving: async () => mockPublic,
  getCommunityGivingEntriesPage: async () => ({
    items: mockRows,
    totalItems: mockRows.length,
    totalPages: 1,
    currentPage: 1,
    itemsPerPage: 20,
    hasNextPage: false,
  }),
  createCommunityGivingEntry: (body: CommunityGivingEntryWrite) => mockCreate(body),
  updateCommunityGivingEntry: (id: number, body: CommunityGivingEntryWrite) => mockUpdate(id, body),
  deleteCommunityGivingEntry: (id: number) => mockDelete(id),
}));

import GivingCard from '../screens/community-giving-screen/components/GivingCard';
import CommunityGivingScreen from '../screens/community-giving-screen/containers/CommunityGivingScreen';
import AdminGivingScreen from '../screens/admin-giving-screen/containers/AdminGivingScreen';

const row = (over: Partial<CommunityGivingEntryDto> = {}): CommunityGivingEntryDto => ({
  id: 4,
  givenOn: '2026-11-10',
  organisationName: 'Prihvatilište Novi Sad',
  amountRsd: 40000,
  purpose: 0,
  note: null,
  createdByUserId: 1,
  createdAt: '2026-11-10T10:00:00Z',
  updatedAt: '2026-11-10T10:00:00Z',
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  clearCache();
  mockPublic = HIDDEN;
  mockRows = [];
});
afterEach(() => setPlatform('web'));

describe('GivingCard', () => {
  it('is not there while the server does not show the pledge', async () => {
    renderDesktop(<GivingCard />);
    await act(async () => {});
    expect(screen.queryByText('PetBooker gives back')).toBeNull();
  });

  it('states the pledge and what was given, and opens the page', async () => {
    mockPublic = SHOWN;
    renderDesktop(<GivingCard />);

    expect(await screen.findByText('PetBooker gives back')).toBeTruthy();
    expect(
      screen.getByText('PetBooker gives 5% of what it earns to the care of animals without a home.')
    ).toBeTruthy();
    expect(screen.getByText(/given so far$/)).toBeTruthy();
    fireEvent.press(screen.getByText('PetBooker gives back'));
    expect(mockNavigate).toHaveBeenCalledWith('CommunityGiving', undefined);
  });
});

describeBothLayouts('CommunityGivingScreen', ({ renderScreen }) => {
  it('says there is nothing yet while the pledge is not shown', async () => {
    renderScreen(<CommunityGivingScreen />);
    expect(await screen.findByText('Nothing to show here yet.')).toBeTruthy();
    expect(screen.queryByTestId('giving-page')).toBeNull();
  });

  it('shows the pledge, the total, the purposes and the newest gifts', async () => {
    mockPublic = SHOWN;
    renderScreen(<CommunityGivingScreen />);

    expect(await screen.findByTestId('giving-page')).toBeTruthy();
    expect(screen.getByText(/^PetBooker gives 5% of what it earns/)).toBeTruthy();
    expect(screen.getByText(/Since /)).toBeTruthy();
    expect(screen.getByTestId('giving-total')).toHaveTextContent(/55,000\.00/);
    expect(screen.getByText('2 gifts')).toBeTruthy();
    expect(screen.getAllByText('Vet care').length).toBeGreaterThan(0);
    expect(screen.getByText('Udruženje Šapa')).toBeTruthy();
    expect(screen.getByText('Food for the winter')).toBeTruthy();
    // Newest first, as the server sent them.
    const ids = screen.getAllByTestId(/^giving-entry-/).map((n) => n.props.testID);
    expect(ids).toEqual(['giving-entry-2', 'giving-entry-1']);
  });
});

describeBothLayouts('AdminGivingScreen', ({ renderScreen }) => {
  it('says whether the pledge is shown to members', async () => {
    renderScreen(<AdminGivingScreen />);
    expect(await screen.findByText(/^The pledge is hidden from members/)).toBeTruthy();
    expect(await screen.findByText('No gifts recorded yet.')).toBeTruthy();
  });

  it('names what is missing, then records a gift', async () => {
    mockPublic = SHOWN;
    renderScreen(<AdminGivingScreen />);
    expect(
      await screen.findByText('The pledge is shown to members: 5% of what PetBooker earns.')
    ).toBeTruthy();

    fireEvent.press(screen.getByTestId('giving-submit'));
    expect(screen.getByText('Enter who received it.')).toBeTruthy();
    expect(screen.getByText('Enter an amount greater than zero.')).toBeTruthy();
    expect(mockCreate).not.toHaveBeenCalled();

    fireEvent.changeText(screen.getByTestId('giving-organisation'), ' Udruženje Šapa ');
    fireEvent.changeText(screen.getByTestId('giving-amount'), '12 500,50');
    fireEvent.press(screen.getByText('Food'));
    fireEvent.press(screen.getByTestId('giving-day'));
    fireEvent.press(screen.getByText('pick-a-day'));
    await act(async () => {
      fireEvent.press(screen.getByTestId('giving-submit'));
    });

    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        organisationName: 'Udruženje Šapa',
        amountRsd: 12500.5,
        purpose: 1,
      })
    );
    expect(mockShowSuccess).toHaveBeenCalledWith('Gift recorded');
  });

  it('corrects an entry and removes one after a confirmation', async () => {
    mockRows = [row(), row({ id: 5, organisationName: 'Udruženje Šapa', purpose: 1 })];
    renderScreen(<AdminGivingScreen />);
    expect(await screen.findByTestId('giving-row-4')).toBeTruthy();

    fireEvent.press(screen.getAllByText('Edit')[0]);
    expect(screen.getByText('Edit the gift')).toBeTruthy();
    fireEvent.changeText(screen.getByTestId('giving-amount'), '41000');
    await act(async () => {
      fireEvent.press(screen.getByText('Save changes'));
    });
    expect(mockUpdate).toHaveBeenCalledWith(4, expect.objectContaining({ amountRsd: 41000 }));
    expect(mockShowSuccess).toHaveBeenCalledWith('Gift saved');

    fireEvent.press(screen.getAllByText('Remove')[1]);
    expect(mockAlert).toHaveBeenCalledWith(
      'Remove this gift?',
      expect.any(String),
      expect.any(Array)
    );
    const buttons = mockAlert.mock.calls.at(-1)![2] as AlertButton[];
    await act(async () => {
      await buttons.find((b) => b.text === 'Remove')!.onPress!();
    });
    expect(mockDelete).toHaveBeenCalledWith(5);
    await waitFor(() => expect(screen.queryByTestId('giving-row-5')).toBeNull());
  });
});
