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
 * The health record form (backend docs/community/health-records.md §6.6): the kind decides the
 * fields, "log the next one" starts from the due item, an edit sends the whole record back.
 */

let mockAuth = { isProviderProfile: false, isLoggedIn: true, currentUser: { id: 7 } };
jest.mock('../context/AuthContext', () => ({ useAuth: () => mockAuth }));

const mockTypeNames = [
  '',
  'Vet visit',
  'Vaccination',
  'Deworming',
  'Flea and tick',
  'Medication',
  'Surgery',
  'Lab result',
  'Allergy',
  'Chronic condition',
  'Weight',
  'Other',
];
jest.mock('../context/LocaleContext', () => {
  const { translate } = jest.requireActual('../i18n');
  const { pluralForm } = jest.requireActual('../i18n/plural');
  const value = {
    t: (key: string, params?: Record<string, unknown>) => translate('en', key, params),
    tPlural: (n: number, keys: Record<string, string>, params?: Record<string, unknown>) =>
      translate('en', keys[pluralForm('en', n)], { n, count: n, ...params }),
    tEnum: (name: string, v: number, fallback?: string) =>
      name === 'petHealthRecordType'
        ? (mockTypeNames[v] ?? fallback ?? '')
        : (fallback ?? String(v)),
    language: 'en',
  };
  return { useLocale: () => value };
});

// The API's field table, as /enums publishes it (backend PetHealthRecordFieldRules).
jest.mock('../context/EnumsContext', () => {
  const entry = (value: number, requiredFields: string[], allowedFields: string[]) => ({
    value,
    name: String(value),
    requiredFields,
    allowedFields: [...requiredFields, ...allowedFields],
  });
  const enums = {
    petHealthRecordType: [
      entry(1, ['title'], ['diagnosis', 'treatment', 'weightKg', 'nextDueOn']),
      entry(2, ['productName'], ['title', 'batchNumber', 'validUntil', 'nextDueOn']),
      entry(5, ['productName'], ['dosage', 'frequency', 'endsOn', 'nextDueOn']),
      entry(10, ['weightKg'], []),
    ],
  };
  return { useEnums: () => ({ enums, isLoading: false }) };
});

const mockShowError = jest.fn();
const mockShowSuccess = jest.fn();
jest.mock('../context/ToastContext', () => ({
  useToast: () => ({
    showError: mockShowError,
    showSuccess: mockShowSuccess,
    showInfo: jest.fn(),
    showToast: jest.fn(),
  }),
}));

// Files (FE-H3): the picker and the upload are the device's and the network's.
const mockPickPdfs = jest.fn();
jest.mock('../services/attachment-picker', () => ({
  ...jest.requireActual('../services/attachment-picker'),
  pickHealthPdfs: (limit: number) => mockPickPdfs(limit),
}));
const mockUploadFile = jest.fn(async (..._a: unknown[]) => ({ id: '77' }));
jest.mock('../services/files', () => ({
  ...jest.requireActual('../services/files'),
  uploadFile: (...a: unknown[]) => mockUploadFile(...a),
}));
jest.mock('../components/shared/PrivateImage', () => {
  const { View } = jest.requireActual('react-native');
  return { __esModule: true, default: () => <View />, usePrivateImageSource: () => null };
});

const mockGoBack = jest.fn();
let mockRoute: { name: string; params: Record<string, unknown> } = {
  name: 'AddPetHealthRecord',
  params: {},
};
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({
    navigate: jest.fn(),
    canGoBack: () => true,
    goBack: mockGoBack,
    popTo: jest.fn(),
  }),
  useRoute: () => ({ key: 'k', ...mockRoute }),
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

const mockRabies: PetHealthRecordDto = {
  id: 8,
  petId: 4,
  petName: 'Bela',
  type: 2,
  occurredOn: '2025-12-05',
  title: 'Rabies',
  productName: 'Nobivac Rabies',
  nextDueOn: '2026-12-05',
  clinic: 'Vet Novi Sad',
  dueState: PetHealthDueState.DueSoon,
};

const mockWithFile: PetHealthRecordDto = {
  ...mockRabies,
  id: 9,
  attachments: [
    {
      id: 5,
      name: 'sticker.jpg',
      src: '/files/s.jpg',
      mimeType: 'image/jpeg',
      contentType: 0,
      sizeBytes: 90_000,
    },
  ],
};

const mockGetRecord = jest.fn(async (id: number) => {
  if (id === 8) return mockRabies;
  if (id === 9) return mockWithFile;
  throw new Error('Not found');
});
const mockCreate = jest.fn(async (body: object) => ({ id: 31, ...body }));
const mockUpdate = jest.fn(async (id: number, body: object) => ({ id, ...body }));
jest.mock('../services/pet-health-records', () => ({
  ...jest.requireActual('../services/pet-health-records'),
  getPetHealthOverview: async () => mockOverview,
  getPetHealthRecord: (id: number) => mockGetRecord(id),
  getPetHealthRecordsPage: async (params: { type?: number }) => ({
    items: params.type === 2 ? [mockRabies] : [],
    totalItems: params.type === 2 ? 1 : 0,
    totalPages: 1,
    currentPage: 1,
    itemsPerPage: 50,
    hasNextPage: false,
  }),
  createPetHealthRecord: (body: object) => mockCreate(body),
  updatePetHealthRecord: (id: number, body: object) => mockUpdate(id, body),
}));

import PetHealthRecordFormScreen from '../screens/pet-health-record-form-screen/containers/PetHealthRecordFormScreen';

beforeEach(() => {
  jest.clearAllMocks();
  clearCache();
  mockAuth = { isProviderProfile: false, isLoggedIn: true, currentUser: { id: 7 } };
  mockRoute = { name: 'AddPetHealthRecord', params: { petId: 4 } };
});

afterEach(() => setPlatform('web'));

describeBothLayouts('PetHealthRecordFormScreen', ({ renderScreen }) => {
  it('asks for the kind first, then shows the fields that kind takes', async () => {
    renderScreen(<PetHealthRecordFormScreen />);

    expect(await screen.findByText(/^What kind of record\?/)).toBeTruthy();
    expect(screen.queryByLabelText('Vaccine')).toBeNull();

    fireEvent.press(screen.getByText('Vaccination'));

    expect(screen.getByText('Type: Vaccination')).toBeTruthy();
    // A rabies shot is due, so the form offers to mark it done; nothing is chosen until asked.
    expect(await screen.findByLabelText('Completes: Nothing')).toBeTruthy();
    expect(screen.getByLabelText('Vaccine')).toBeTruthy();
    expect(screen.getByLabelText('Batch number')).toBeTruthy();
    expect(screen.getByText('Valid until')).toBeTruthy();
    expect(screen.getByText('Next due')).toBeTruthy();
    expect(screen.queryByLabelText('Weight')).toBeNull();
    expect(screen.queryByLabelText('Dose')).toBeNull();

    fireEvent.press(screen.getByText('Change'));
    fireEvent.press(screen.getByText('Weight'));

    expect(screen.getByLabelText('Weight')).toBeTruthy();
    expect(screen.queryByLabelText('Vaccine')).toBeNull();
    expect(screen.queryByText('Next due')).toBeNull();
    // Nothing of this kind is due, so there is nothing to complete.
    await act(async () => {});
    expect(screen.queryByText('Completes')).toBeNull();
  });

  it('starts a list filtered to one kind as that kind', async () => {
    mockRoute = { name: 'AddPetHealthRecord', params: { petId: 4, type: 5 } };
    renderScreen(<PetHealthRecordFormScreen />);

    expect(await screen.findByText('Type: Medication')).toBeTruthy();
    expect(screen.getByLabelText('Medicine')).toBeTruthy();
    expect(screen.getByLabelText('Dose')).toBeTruthy();
    expect(screen.getByText('Last dose')).toBeTruthy();
  });

  it('names what is missing and sends nothing', async () => {
    renderScreen(<PetHealthRecordFormScreen />);
    fireEvent.press(await screen.findByText('Vaccination'));

    fireEvent.press(screen.getByText('Save record'));

    expect((await screen.findAllByText('Add the product or vaccine name.')).length).toBeGreaterThan(
      0
    );
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("saves only the kind's fields, with the due date from a quick pick", async () => {
    renderScreen(<PetHealthRecordFormScreen />);
    fireEvent.press(await screen.findByText('Vaccination'));

    fireEvent.changeText(screen.getByLabelText('Vaccine'), '  Nobivac DHPPi ');
    fireEvent.changeText(screen.getByLabelText('Clinic'), 'Vet Novi Sad');
    fireEvent.press(screen.getByText('In 1 year'));
    expect(screen.getByText("We'll remind you a week before.")).toBeTruthy();
    fireEvent.press(screen.getByText('Save record'));

    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        petId: 4,
        type: 2,
        occurredOn: '2026-12-03',
        productName: 'Nobivac DHPPi',
        nextDueOn: '2027-12-03',
        clinic: 'Vet Novi Sad',
        weightKg: null,
        dosage: null,
        followUpOfRecordId: null,
      })
    );
    expect(mockShowSuccess).toHaveBeenCalledWith('Record saved');
    expect(mockGoBack).toHaveBeenCalled();
  });

  it('logs the next one from a due item: same kind and product, and it completes that item', async () => {
    mockRoute = { name: 'AddPetHealthRecord', params: { petId: 4, type: 2, followUpOf: 8 } };
    renderScreen(<PetHealthRecordFormScreen />);

    expect(await screen.findByText('Type: Vaccination')).toBeTruthy();
    expect(screen.getByLabelText('Vaccine').props.value).toBe('Nobivac Rabies');
    expect(screen.getByLabelText('Clinic').props.value).toBe('Vet Novi Sad');
    expect(await screen.findByText('Rabies · Due Dec 5, 2026')).toBeTruthy();

    fireEvent.press(screen.getByText('Save record'));

    await waitFor(() =>
      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({ type: 2, productName: 'Nobivac Rabies', followUpOfRecordId: 8 })
      )
    );
  });

  it('drops the follow-up when the kind changes', async () => {
    mockRoute = { name: 'AddPetHealthRecord', params: { petId: 4, type: 2, followUpOf: 8 } };
    renderScreen(<PetHealthRecordFormScreen />);
    await screen.findByText('Rabies · Due Dec 5, 2026');

    fireEvent.press(screen.getByText('Change'));
    fireEvent.press(screen.getByText('Medication'));
    fireEvent.press(screen.getByText('Save record'));

    await waitFor(() => expect(mockCreate).toHaveBeenCalled());
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({ type: 5, followUpOfRecordId: null, title: null })
    );
  });

  it('edits a stored record and sends it whole, noting a due date inside the week', async () => {
    mockRoute = { name: 'EditPetHealthRecord', params: { petId: 4, recordId: 8 } };
    renderScreen(<PetHealthRecordFormScreen />);

    expect(await screen.findByText('Edit health record')).toBeTruthy();
    expect(await screen.findByText('Type: Vaccination')).toBeTruthy();
    expect(
      screen.getByText("This is due within a week, so there's no early reminder.")
    ).toBeTruthy();

    fireEvent.changeText(screen.getByLabelText('Batch number'), 'A123');
    fireEvent.press(screen.getByText('Save record'));

    await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
    expect(mockUpdate).toHaveBeenCalledWith(
      8,
      expect.objectContaining({
        petId: 4,
        type: 2,
        occurredOn: '2025-12-05',
        title: 'Rabies',
        productName: 'Nobivac Rabies',
        batchNumber: 'A123',
        nextDueOn: '2026-12-05',
      })
    );
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("shows the API's refusal and stays on the form", async () => {
    mockCreate.mockImplementationOnce(async () => {
      throw new Error('This detail doesn’t apply to this kind of record.');
    });
    renderScreen(<PetHealthRecordFormScreen />);
    fireEvent.press(await screen.findByText('Weight'));
    fireEvent.changeText(screen.getByLabelText('Weight'), '12,5');
    fireEvent.press(screen.getByText('Save record'));

    await waitFor(() =>
      expect(mockShowError).toHaveBeenCalledWith(
        'This detail doesn’t apply to this kind of record.'
      )
    );
    expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ type: 10, weightKg: 12.5 }));
    expect(mockGoBack).not.toHaveBeenCalled();
  });

  it("says when the pet isn't the caller's", async () => {
    mockRoute = { name: 'AddPetHealthRecord', params: { petId: 99 } };
    renderScreen(<PetHealthRecordFormScreen />);

    expect(await screen.findByText("This pet isn't in your health records.")).toBeTruthy();
  });

  it('tells a business login that health records need a personal account', async () => {
    mockAuth = { ...mockAuth, isProviderProfile: true };
    renderScreen(<PetHealthRecordFormScreen />);

    expect(await screen.findByText('Health records need a personal account.')).toBeTruthy();
  });

  it('keeps a stored file, uploads a new one on save, and sends both', async () => {
    mockRoute = { name: 'EditPetHealthRecord', params: { petId: 4, recordId: 9 } };
    mockPickPdfs.mockResolvedValue([
      {
        uri: 'file:///lab.pdf',
        fileName: 'lab.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 200_000,
      },
    ]);
    renderScreen(<PetHealthRecordFormScreen />);

    expect(await screen.findByText('Type: Vaccination')).toBeTruthy();
    expect(screen.getByLabelText('Remove sticker.jpg')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByText('Add PDF'));
    });
    expect(screen.getByText('lab.pdf')).toBeTruthy();
    fireEvent.press(screen.getByText('Save record'));

    await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
    expect(mockUploadFile).toHaveBeenCalledTimes(1);
    expect(mockUploadFile).toHaveBeenCalledWith('file:///lab.pdf', 'lab.pdf', 'application/pdf');
    expect(mockUpdate).toHaveBeenCalledWith(
      9,
      expect.objectContaining({ attachments: [{ id: 5 }, { fileUploadId: 77, name: 'lab.pdf' }] })
    );
  });

  it('sends no files for a new record without any, and uploads nothing', async () => {
    renderScreen(<PetHealthRecordFormScreen />);
    fireEvent.press(await screen.findByText('Vaccination'));
    fireEvent.changeText(screen.getByLabelText('Vaccine'), 'Nobivac DHPPi');
    fireEvent.press(screen.getByText('Save record'));

    await waitFor(() => expect(mockCreate).toHaveBeenCalled());
    expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ attachments: [] }));
    expect(mockUploadFile).not.toHaveBeenCalled();
  });
});
