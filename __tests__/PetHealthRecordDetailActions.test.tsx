import React from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { describeBothLayouts, setPlatform } from './test-utils';
import { clearCache } from '../services/cache';
import {
  PetHealthDueState,
  type PetHealthOverviewDto,
  type PetHealthRecordDto,
} from '../services/pet-health-records';

/**
 * What the owner can do from one record (backend docs/community/health-records.md §6.7): edit it,
 * delete it for good, and, while it is due, log the next one or remove the due date.
 */

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({ isProviderProfile: false, isLoggedIn: true, currentUser: { id: 7 } }),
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
        ? (['', 'Vet visit', 'Vaccination'][v] ?? fallback ?? '')
        : (fallback ?? String(v)),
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

type AlertButton = { text: string; style?: string; onPress?: () => unknown };
const mockAlert = jest.fn((..._a: unknown[]) => undefined);
jest.mock('../services/alert', () => ({ showAlert: (...a: unknown[]) => mockAlert(...a) }));
/** Presses a button of the last confirmation shown, as the user would. */
const pressAlertButton = async (text: string) => {
  const buttons = mockAlert.mock.calls.at(-1)![2] as AlertButton[];
  await act(async () => {
    await buttons.find((b) => b.text === text)!.onPress!();
  });
};

const mockNavigate = jest.fn();
const mockGoBack = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({
    navigate: mockNavigate,
    canGoBack: () => true,
    goBack: mockGoBack,
    popTo: jest.fn(),
  }),
  useRoute: () => ({ name: 'PetHealthRecordDetail', key: 'k', params: { petId: 4, recordId: 8 } }),
  useFocusEffect: jest.fn(),
}));

const mockOverview: PetHealthOverviewDto = {
  today: '2026-12-03',
  dueSoonDays: 7,
  pets: [
    {
      petId: 4,
      petName: 'Bela',
      petType: 1,
      recordCount: 1,
      openDueCount: 1,
      overdueCount: 0,
      dueSoonCount: 1,
    },
  ],
};

let mockRecord: PetHealthRecordDto;
const mockUpdate = jest.fn(async (id: number, body: object) => ({ id, ...body }));
const mockDelete = jest.fn(async (_id: number) => undefined);
jest.mock('../services/pet-health-records', () => ({
  ...jest.requireActual('../services/pet-health-records'),
  getPetHealthOverview: async () => mockOverview,
  getPetHealthRecord: async () => mockRecord,
  updatePetHealthRecord: (id: number, body: object) => mockUpdate(id, body),
  deletePetHealthRecord: (id: number) => mockDelete(id),
}));

// Files load with the session (PrivateImage); what's tested here is what the page offers.
jest.mock('../components/shared/PrivateImage', () => {
  const { View } = jest.requireActual('react-native');
  return { __esModule: true, default: () => <View />, usePrivateImageSource: () => null };
});

import PetHealthRecordDetailScreen from '../screens/pet-health-record-screen/containers/PetHealthRecordDetailScreen';

const RABIES: PetHealthRecordDto = {
  id: 8,
  petId: 4,
  petName: 'Bela',
  type: 2,
  occurredOn: '2025-12-05',
  title: 'Rabies',
  productName: 'Nobivac Rabies',
  batchNumber: 'A123',
  nextDueOn: '2026-12-05',
  clinic: 'Vet Novi Sad',
  dueState: PetHealthDueState.DueSoon,
};

beforeEach(() => {
  jest.clearAllMocks();
  clearCache();
  mockRecord = { ...RABIES };
});

afterEach(() => setPlatform('web'));

describeBothLayouts('PetHealthRecordDetailScreen actions', ({ renderScreen }) => {
  it('logs the next one as a new record of the same kind that completes this one', async () => {
    renderScreen(<PetHealthRecordDetailScreen />);

    fireEvent.press(await screen.findByText('Log the next one'));

    expect(mockNavigate).toHaveBeenCalledWith('AddPetHealthRecord', {
      petId: 4,
      type: 2,
      followUpOf: 8,
    });
  });

  it('opens the form to edit the record, with the record as a head start', async () => {
    renderScreen(<PetHealthRecordDetailScreen />);

    fireEvent.press(await screen.findByText('Edit'));

    expect(mockNavigate).toHaveBeenCalledWith(
      'EditPetHealthRecord',
      expect.objectContaining({ petId: 4, recordId: 8, record: expect.objectContaining({ id: 8 }) })
    );
  });

  it('removes the due date after asking, sending the rest of the record unchanged', async () => {
    renderScreen(<PetHealthRecordDetailScreen />);

    fireEvent.press(await screen.findByText('Remove the due date'));
    expect(mockAlert).toHaveBeenCalledWith(
      'Remove the due date?',
      "The record stays, but it won't be due any more and you won't get a reminder.",
      expect.any(Array)
    );
    expect(mockUpdate).not.toHaveBeenCalled();

    await pressAlertButton('Remove the due date');

    expect(mockUpdate).toHaveBeenCalledWith(
      8,
      expect.objectContaining({
        petId: 4,
        type: 2,
        occurredOn: '2025-12-05',
        title: 'Rabies',
        productName: 'Nobivac Rabies',
        batchNumber: 'A123',
        clinic: 'Vet Novi Sad',
        nextDueOn: null,
      })
    );
    expect(mockShowSuccess).toHaveBeenCalledWith('Due date removed');
  });

  it('deletes for good after a warning that it cannot be restored', async () => {
    renderScreen(<PetHealthRecordDetailScreen />);

    fireEvent.press(await screen.findByText('Delete'));
    expect(mockAlert).toHaveBeenCalledWith(
      'Delete this record?',
      "It's erased at once and can't be restored.",
      expect.arrayContaining([expect.objectContaining({ text: 'Delete', style: 'destructive' })])
    );

    await pressAlertButton('Delete');

    expect(mockDelete).toHaveBeenCalledWith(8);
    expect(mockShowSuccess).toHaveBeenCalledWith('Record deleted');
    expect(mockGoBack).toHaveBeenCalled();
  });

  it('keeps the record on screen when the delete fails', async () => {
    mockDelete.mockImplementationOnce(async () => {
      throw new Error('Network error');
    });
    renderScreen(<PetHealthRecordDetailScreen />);

    fireEvent.press(await screen.findByText('Delete'));
    await pressAlertButton('Delete');

    await waitFor(() => expect(mockShowError).toHaveBeenCalledWith('Network error'));
    expect(mockGoBack).not.toHaveBeenCalled();
  });

  it('offers no due actions once the item is done', async () => {
    mockRecord = {
      ...RABIES,
      dueState: PetHealthDueState.Done,
      followedUpByRecordId: 20,
    } as PetHealthRecordDto;
    renderScreen(<PetHealthRecordDetailScreen />);

    expect(await screen.findByText('Edit')).toBeTruthy();
    expect(screen.queryByText('Log the next one')).toBeNull();
    expect(screen.queryByText('Remove the due date')).toBeNull();
  });

  it("lists the record's files, and warns that deleting the record takes them along", async () => {
    mockRecord = {
      ...RABIES,
      attachments: [
        {
          id: 1,
          name: 'sticker.jpg',
          src: '/files/f1',
          mimeType: 'image/jpeg',
          contentType: 0,
          sizeBytes: 90_000,
        },
        {
          id: 2,
          name: 'lab.pdf',
          src: '/files/f2',
          mimeType: 'application/pdf',
          contentType: 1,
          sizeBytes: 184_320,
        },
      ],
    };
    renderScreen(<PetHealthRecordDetailScreen />);

    expect(await screen.findByText('Files (2)')).toBeTruthy();
    expect(screen.getByLabelText('View sticker.jpg')).toBeTruthy();
    expect(screen.getByText('lab.pdf')).toBeTruthy();
    expect(screen.getByText('180 KB')).toBeTruthy();
    expect(screen.getByText('Open PDF')).toBeTruthy();

    fireEvent.press(screen.getByText('Delete'));
    expect(mockAlert).toHaveBeenCalledWith(
      'Delete this record?',
      "It's erased at once with its files, and can't be restored.",
      expect.any(Array)
    );
  });

  it('leaves the files alone when the due date is removed', async () => {
    mockRecord = {
      ...RABIES,
      attachments: [
        {
          id: 2,
          name: 'lab.pdf',
          src: '/files/f2',
          mimeType: 'application/pdf',
          contentType: 1,
          sizeBytes: 1024,
        },
      ],
    };
    renderScreen(<PetHealthRecordDetailScreen />);

    fireEvent.press(await screen.findByText('Remove the due date'));
    await pressAlertButton('Remove the due date');

    await waitFor(() => expect(mockUpdate).toHaveBeenCalled());
    expect(mockUpdate).toHaveBeenCalledWith(8, expect.objectContaining({ attachments: null }));
  });

  it('has no files section for a record without files', async () => {
    renderScreen(<PetHealthRecordDetailScreen />);

    expect(await screen.findByText('Edit')).toBeTruthy();
    expect(screen.queryByText(/^Files/)).toBeNull();
  });
});
