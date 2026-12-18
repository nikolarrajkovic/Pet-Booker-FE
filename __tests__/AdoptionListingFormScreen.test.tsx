import React from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { describeBothLayouts, setPlatform } from './test-utils';
import { clearCache } from '../services/cache';
import { ApiError } from '../services/http';
import { listingFixture } from './adoptionFixtures';
import { AdoptionListingStatus, type AdoptionListingDto } from '../services/adoption-listings';

/**
 * The listing form (backend docs/community/adoption-frontend.md §6.3.3): who may open it, what it
 * asks, what an edit sends, and when an edit goes back to review or is locked.
 */

let mockAuth: any = {
  isLoggedIn: true,
  isProviderProfile: false,
  isAdmin: false,
  currentUser: { id: 3 },
};
jest.mock('../context/AuthContext', () => ({ useAuth: () => mockAuth }));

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
const mockReplace = jest.fn();
const mockGoBack = jest.fn();
const mockDispatch = jest.fn();
// The unsaved-changes guard (T23): whether it is on, and what it does when the form is left.
const mockPreventRemove = jest.fn();
let mockRoute: { name: string; params: Record<string, unknown> } = {
  name: 'CreateAdoptionListing',
  params: {},
};
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({
    navigate: mockNavigate,
    replace: mockReplace,
    canGoBack: () => true,
    goBack: mockGoBack,
    popTo: jest.fn(),
    dispatch: mockDispatch,
  }),
  useRoute: () => ({ key: 'k', ...mockRoute }),
  useFocusEffect: jest.fn(),
  usePreventRemove: (prevent: boolean, onLeave: unknown) => mockPreventRemove(prevent, onLeave),
}));

let mockListing: AdoptionListingDto = listingFixture({ isMine: true, openRequestCount: 0 });
let mockSummary: any = { activeListings: 1, maxOpenListings: 5 };
let mockDateOfBirth = '1990-05-01';
const mockCreate = jest.fn(async (draft: object) => ({ ...listingFixture(), id: 40, ...draft }));
const mockUpdate = jest.fn(async (id: number, draft: object) => ({ ...mockListing, id, ...draft }));
jest.mock('../services/adoption-listings', () => ({
  ...jest.requireActual('../services/adoption-listings'),
  getAdoptionListing: async () => mockListing,
  getAdoptionSummary: async () => mockSummary,
  createAdoptionListing: (draft: object) => mockCreate(draft),
  updateAdoptionListing: (id: number, draft: object) => mockUpdate(id, draft),
}));
jest.mock('../services/users', () => ({
  ...jest.requireActual('../services/users'),
  getUser: async () => ({
    id: 3,
    dateOfBirth: mockDateOfBirth,
    address: { city: 'Novi Sad' },
  }),
}));
jest.mock('../services/pets', () => ({
  ...jest.requireActual('../services/pets'),
  getPets: async () => [
    {
      id: '4',
      ownerUserId: 3,
      name: 'Bela',
      type: 2,
      speciesDetail: null,
      breed: 'Persian',
      sex: 2,
      dateOfBirth: '2023-03-01',
      photos: [],
    },
  ],
}));
jest.mock('../components/shared/PrivateImage', () => {
  const { Text } = require('react-native');
  return { __esModule: true, default: () => <Text>private-image</Text> };
});

let mockGuidelinesOk = true;
const mockEnsureAccepted = jest.fn(async () => mockGuidelinesOk);
jest.mock('../hooks/useCommunityGuidelinesGate', () => ({
  useCommunityGuidelinesGate: () => ({
    ensureAccepted: mockEnsureAccepted,
    reopen: jest.fn(async () => true),
    modal: null,
    mustAccept: false,
  }),
}));

import AdoptionListingFormScreen from '../screens/adoption-screen/containers/AdoptionListingFormScreen';

beforeEach(() => {
  jest.clearAllMocks();
  clearCache();
  mockAuth = { isLoggedIn: true, isProviderProfile: false, isAdmin: false, currentUser: { id: 3 } };
  mockRoute = { name: 'CreateAdoptionListing', params: {} };
  mockListing = listingFixture({ isMine: true, openRequestCount: 0 });
  mockSummary = { activeListings: 1, maxOpenListings: 5 };
  mockDateOfBirth = '1990-05-01';
  mockGuidelinesOk = true;
});

afterEach(() => setPlatform('web'));

const edit = () => {
  mockRoute = { name: 'EditAdoptionListing', params: { listingId: 12 } };
};

describeBothLayouts('AdoptionListingFormScreen', ({ renderScreen }) => {
  it('starts a new listing with the city from the profile and the free rule', async () => {
    renderScreen(<AdoptionListingFormScreen />);

    expect(await screen.findByText('Start from one of my pets')).toBeTruthy();
    await waitFor(() => expect(screen.getByLabelText('City').props.value).toBe('Novi Sad'));
    expect(screen.getByText('Send for review')).toBeTruthy();
    expect(screen.getByLabelText('I am 18 or older.')).toBeTruthy();
  });

  it('fills the animal from one of my pets', async () => {
    renderScreen(<AdoptionListingFormScreen />);

    fireEvent.press(await screen.findByText('Bela'));

    expect(screen.getByLabelText('Name').props.value).toBe('Bela');
    expect(screen.getByLabelText('Breed').props.value).toBe('Persian');
  });

  it('names what is missing and sends nothing', async () => {
    renderScreen(<AdoptionListingFormScreen />);

    fireEvent.press(await screen.findByText('Send for review'));

    expect(
      (await screen.findAllByText('Give the listing a title (5 to 100 characters).')).length
    ).toBeGreaterThan(0);
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('saves an unchanged edit without its photos and goes back to the listing', async () => {
    edit();
    renderScreen(<AdoptionListingFormScreen />);

    fireEvent.press(await screen.findByText('Save changes'));

    await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
    expect(mockUpdate).toHaveBeenCalledWith(
      12,
      expect.objectContaining({ title: 'Mila traži dom', breed: 'Mešanac', photosChanged: false })
    );
    expect(mockShowSuccess).toHaveBeenCalledWith('Changes saved');
    expect(mockGoBack).toHaveBeenCalled();
  });

  it('asks before an edited listing is left, and not once it is saved', async () => {
    edit();
    renderScreen(<AdoptionListingFormScreen />);
    const guardOn = () => mockPreventRemove.mock.calls.at(-1)![0] as boolean;
    const leave = () =>
      (mockPreventRemove.mock.calls.at(-1)![1] as (e: object) => void)({
        data: { action: { type: 'GO_BACK' } },
      });

    const title = await screen.findByLabelText('Title');
    expect(guardOn()).toBe(false);
    fireEvent.changeText(title, 'Mila is looking for a home');
    expect(guardOn()).toBe(true);

    fireEvent.press(screen.getByText('Save and send for review'));
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
    act(() => leave());
    expect(mockDispatch).toHaveBeenCalledWith({ type: 'GO_BACK' });
  });

  it('warns that a text change sends an approved listing back to review', async () => {
    edit();
    renderScreen(<AdoptionListingFormScreen />);

    fireEvent.changeText(await screen.findByLabelText('Title'), 'Mila is looking for a home');

    expect(screen.getByText(/sends your listing back for review/)).toBeTruthy();
    expect(screen.getByText('Save and send for review')).toBeTruthy();
    expect(screen.queryByLabelText('I am 18 or older.')).toBeNull();
  });

  it('locks the reviewed fields while people wait for an answer', async () => {
    mockListing = listingFixture({ isMine: true, openRequestCount: 2 });
    edit();
    renderScreen(<AdoptionListingFormScreen />);

    expect(await screen.findByText(/can't change while people are waiting/)).toBeTruthy();
    expect(screen.getByLabelText('Title').props.editable).toBe(false);
  });

  it("refuses someone else's listing", async () => {
    mockListing = listingFixture({ isMine: false });
    edit();
    renderScreen(<AdoptionListingFormScreen />);

    expect(await screen.findByText('You can only edit your own listings.')).toBeTruthy();
  });

  it('offers List again instead of editing an adopted listing', async () => {
    mockListing = listingFixture({ isMine: true, status: AdoptionListingStatus.Adopted });
    edit();
    renderScreen(<AdoptionListingFormScreen />);

    expect(await screen.findByText('This listing can no longer be edited.')).toBeTruthy();
    fireEvent.press(screen.getByText('List again'));
    expect(mockNavigate).toHaveBeenCalledWith('CreateAdoptionListing', { fromListingId: 12 });
  });

  it('stops at the listing cap', async () => {
    mockSummary = { activeListings: 5, maxOpenListings: 5 };
    renderScreen(<AdoptionListingFormScreen />);

    expect(await screen.findByText(/You already have 5 active listings/)).toBeTruthy();
  });

  it('stops a member under 18', async () => {
    mockDateOfBirth = '2012-01-01';
    renderScreen(<AdoptionListingFormScreen />);

    expect(await screen.findByText('You must be 18 or older to list an animal.')).toBeTruthy();
  });

  it('stops a business login', async () => {
    mockAuth = { ...mockAuth, isProviderProfile: true };
    renderScreen(<AdoptionListingFormScreen />);

    expect(await screen.findByText(/Adoption needs a personal account/)).toBeTruthy();
  });
  // ── The guidelines gate and the content filter (FE-A7) ────────────────────────────────
  it('saves nothing until the member accepts the guidelines', async () => {
    mockGuidelinesOk = false;
    edit();
    renderScreen(<AdoptionListingFormScreen />);

    fireEvent.press(await screen.findByText('Save changes'));
    await waitFor(() => expect(mockEnsureAccepted).toHaveBeenCalled());
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("puts the content filter's answer under the field it names", async () => {
    mockUpdate.mockRejectedValueOnce(
      new ApiError(
        'Validation failed.',
        422,
        undefined,
        ['Community_ObjectionableContent'],
        [
          {
            field: 'Listing.Description',
            code: 'Community_ObjectionableContent',
            message: 'This text breaks the community guidelines.',
          },
        ]
      )
    );
    edit();
    renderScreen(<AdoptionListingFormScreen />);

    fireEvent.press(await screen.findByText('Save changes'));
    expect(
      (await screen.findAllByText('This text breaks the community guidelines.')).length
    ).toBeGreaterThan(0);
  });
});

// FE-FO1 (backend docs/community/fostering.md §5.2): the purpose and a foster listing's details.
describeBothLayouts('AdoptionListingFormScreen — fostering', ({ renderScreen }) => {
  it('asks what the animal needs, a new home by default, and shows no foster details for it', async () => {
    renderScreen(<AdoptionListingFormScreen />);

    expect(await screen.findByText(/What does the animal need\?/)).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'A new home' }).props.accessibilityState.checked).toBe(
      true
    );
    expect(screen.queryByLabelText('For about how many weeks?')).toBeNull();
  });

  it('starts on "a temporary home" from the Foster tab and asks for its details', async () => {
    mockRoute = { name: 'CreateAdoptionListing', params: { purpose: 'foster' } };
    renderScreen(<AdoptionListingFormScreen />);

    expect(await screen.findByLabelText('For about how many weeks?')).toBeTruthy();
    expect(
      screen.getByRole('radio', { name: 'A temporary home' }).props.accessibilityState.checked
    ).toBe(true);
    expect(screen.getByText('A litter is listed with its mother as one listing.')).toBeTruthy();
    expect(screen.getByLabelText('Requirements for the carer')).toBeTruthy();

    fireEvent.press(screen.getByText('Send for review'));
    expect(
      (await screen.findAllByText('Say for how many weeks the animal needs a home (1 to 52).'))
        .length
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText('Say whether the carer may keep the animal at the end.').length
    ).toBeGreaterThan(0);
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('keeps the purpose of a listing that exists, and saves its foster details', async () => {
    mockListing = listingFixture({
      isMine: true,
      openRequestCount: 0,
      purpose: 1,
      fosterWeeks: 6,
      fosterProvides: 1,
      fosterMayAdopt: false,
    });
    edit();
    renderScreen(<AdoptionListingFormScreen />);

    expect(await screen.findByText(/This listing looks for a temporary home/)).toBeTruthy();
    expect(screen.queryByText(/What does the animal need\?/)).toBeNull();
    fireEvent.changeText(screen.getByLabelText('For about how many weeks?'), '10');
    expect(screen.getByText('Save and send for review')).toBeTruthy();

    fireEvent.press(screen.getByText('Save and send for review'));
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
    expect(mockUpdate).toHaveBeenCalledWith(
      12,
      expect.objectContaining({
        purpose: 1,
        fosterWeeks: 10,
        fosterProvides: 1,
        fosterMayAdopt: false,
      })
    );
  });

  it('locks what a moderator reviewed while the animal is in a temporary home', async () => {
    mockListing = listingFixture({
      isMine: true,
      openRequestCount: 0,
      purpose: 1,
      fosterWeeks: 6,
      fosterProvides: 1,
      fosterMayAdopt: false,
      status: AdoptionListingStatus.Fostered,
    });
    edit();
    renderScreen(<AdoptionListingFormScreen />);

    expect(await screen.findByText(/While the animal is in a temporary home/)).toBeTruthy();
    expect(screen.getByLabelText('Title').props.editable).toBe(false);
    expect(screen.getByLabelText('For about how many weeks?').props.editable).toBe(false);
  });
});
