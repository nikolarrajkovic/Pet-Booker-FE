import React from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { describeBothLayouts, setPlatform } from './test-utils';
import { clearCache } from '../services/cache';
import { ApiError } from '../services/http';
import { listingFixture, requestFixture } from './adoptionFixtures';
import { AdoptionListingPurpose, type AdoptionListingDto } from '../services/adoption-listings';
import { AdoptionRequestStatus } from '../services/adoption-requests';

/**
 * Asking to adopt (backend docs/community/adoption-frontend.md §6.3.4): the gates, the questions,
 * the contact chips with nothing chosen, the consent only while the agreement is published, and
 * what is sent.
 */

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    isLoggedIn: true,
    isProviderProfile: false,
    isAdmin: false,
    currentUser: { id: 9 },
  }),
}));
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
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({
    navigate: mockNavigate,
    replace: mockReplace,
    canGoBack: () => true,
    goBack: jest.fn(),
    popTo: jest.fn(),
  }),
  useRoute: () => ({ key: 'k', name: 'RequestAdoption', params: { listingId: 12 } }),
  useFocusEffect: jest.fn(),
}));

let mockListing: AdoptionListingDto = listingFixture();
let mockSummary: any = { sentOpenTowardCap: 0, maxOpenRequests: 5 };
let mockPublished = false;
let mockAgreementCalls = 0;
const mockCreate = jest.fn(async (write: any) =>
  requestFixture({ id: 81, isMine: true, isForMyListing: false, ...write })
);
jest.mock('../services/adoption-listings', () => ({
  ...jest.requireActual('../services/adoption-listings'),
  getAdoptionListing: async () => mockListing,
  getAdoptionSummary: async () => mockSummary,
}));
jest.mock('../services/adoption-requests', () => ({
  ...jest.requireActual('../services/adoption-requests'),
  createAdoptionRequest: (write: object) => mockCreate(write),
}));
jest.mock('../services/users', () => ({
  ...jest.requireActual('../services/users'),
  getUser: async () => ({
    id: 9,
    dateOfBirth: '1992-02-02',
    phone: '+381 64 123 4567',
    email: 'marko@example.rs',
    address: { city: 'Niš' },
  }),
}));
jest.mock('../services/adoption-agreement', () => ({
  ...jest.requireActual('../services/adoption-agreement'),
  getAdoptionAgreementInfo: async () => {
    mockAgreementCalls += 1;
    return {
      version: mockPublished ? '1.0' : null,
      effectiveOn: null,
      isDraft: false,
      published: mockPublished,
      prevailingLanguage: 'sr',
      files: [],
    };
  },
}));
jest.mock('../components/shared/PrivateImage', () => {
  const { Text } = require('react-native');
  return { __esModule: true, default: () => <Text>private-image</Text> };
});

let mockGuidelinesOk = true;
const mockEnsureAccepted = jest.fn(async () => mockGuidelinesOk);
const mockReopen = jest.fn(async () => true);
jest.mock('../hooks/useCommunityGuidelinesGate', () => ({
  useCommunityGuidelinesGate: () => ({
    ensureAccepted: mockEnsureAccepted,
    reopen: mockReopen,
    modal: null,
    mustAccept: false,
  }),
}));

import RequestAdoptionScreen from '../screens/adoption-screen/containers/RequestAdoptionScreen';

beforeEach(() => {
  jest.clearAllMocks();
  clearCache();
  mockListing = listingFixture();
  mockSummary = { sentOpenTowardCap: 0, maxOpenRequests: 5 };
  mockPublished = false;
  mockAgreementCalls = 0;
  mockGuidelinesOk = true;
});
afterEach(() => setPlatform('web'));

const MESSAGE = 'We have a fenced yard and plenty of time for long walks.';

/** Answers every question; the contact is the account phone. */
const fillForm = (messageLabel = 'Message to the giver') => {
  fireEvent.changeText(screen.getByLabelText(messageLabel), MESSAGE);
  fireEvent.press(screen.getByText('House'));
  fireEvent.press(screen.getByText('Fenced yard'));
  // Renting, children, other pets: "No" each, in that order.
  const noes = screen.getAllByText('No');
  noes.forEach((no) => fireEvent.press(no));
  fireEvent.changeText(screen.getByLabelText('Hours alone a day'), '4');
  fireEvent.press(screen.getByText('Phone · +381 64 123 4567'));
  fireEvent.press(screen.getByLabelText('I am 18 or older.'));
};

describeBothLayouts('RequestAdoptionScreen', ({ renderScreen }) => {
  it('prefills the city and preselects no contact', async () => {
    renderScreen(<RequestAdoptionScreen />);

    expect(await screen.findByDisplayValue('Niš')).toBeTruthy();
    expect(screen.getByText('Ask to adopt Mila')).toBeTruthy();
    for (const chip of [
      'Phone · +381 64 123 4567',
      'E-mail · marko@example.rs',
      'Something else',
    ]) {
      expect(screen.getByText(chip)).toBeTruthy();
    }
    expect(screen.queryAllByRole('radio', { checked: true })).toHaveLength(0);
    // Three ways for the yard.
    expect(screen.getByText('No yard')).toBeTruthy();
    expect(screen.getByText('Unfenced yard')).toBeTruthy();
    expect(screen.getByText(/will see your message, answers and city now/)).toBeTruthy();
  });

  it('asks about other pets only after "Yes"', async () => {
    renderScreen(<RequestAdoptionScreen />);
    await screen.findByDisplayValue('Niš');

    expect(screen.queryByLabelText(/Tell Ana P\./)).toBeNull();
    fireEvent.press(screen.getAllByText('Yes')[2]);
    expect(screen.getByLabelText(/Tell Ana P\./)).toBeTruthy();
  });

  it('blocks a message carrying a phone number, and lists what is missing', async () => {
    renderScreen(<RequestAdoptionScreen />);
    await screen.findByDisplayValue('Niš');

    fireEvent.changeText(
      screen.getByLabelText('Message to the giver'),
      'Please call me on 064 123 4567, I would love to meet Mila.'
    );
    await act(async () => {
      fireEvent.press(screen.getByText('Send request'));
    });

    expect(mockCreate).not.toHaveBeenCalled();
    expect(mockShowError).toHaveBeenCalledWith('Check the marked fields.');
    expect(
      screen.getAllByText(/Remove phone numbers, e-mail addresses and links/).length
    ).toBeGreaterThan(0);
    expect(screen.getAllByText('Confirm that you are 18 or older.').length).toBeGreaterThan(0);
  });

  it('sends the answers and opens the new request in place of the form', async () => {
    renderScreen(<RequestAdoptionScreen />);
    await screen.findByDisplayValue('Niš');
    fillForm();

    await act(async () => {
      fireEvent.press(screen.getByText('Send request'));
    });

    expect(mockCreate).toHaveBeenCalledWith({
      adoptionListingId: 12,
      message: MESSAGE,
      city: 'Niš',
      housingType: 1,
      yardType: 2,
      isRenting: false,
      landlordAllowsPets: null,
      hasChildren: false,
      hasOtherPets: false,
      otherPetsDetails: null,
      experience: null,
      hoursAlonePerDay: 4,
      fosterWeeksOffered: null,
      requesterContact: '+381 64 123 4567',
      confirmsAdult: true,
      acceptsAgreement: false,
    });
    expect(mockShowSuccess).toHaveBeenCalledWith('Request sent. Ana P. will be notified.');
    expect(mockReplace).toHaveBeenCalledWith(
      'AdoptionRequestDetail',
      expect.objectContaining({ requestId: 81 })
    );
  });

  it('shows the consent under the 18+ box only while the agreement is published', async () => {
    mockPublished = true;
    renderScreen(<RequestAdoptionScreen />);
    await screen.findByDisplayValue('Niš');

    const consent = await screen.findByText(/I know PetBooker recommends signing/);
    expect(consent).toBeTruthy();
    fillForm();
    await act(async () => {
      fireEvent.press(screen.getByText('Send request'));
    });
    expect(mockCreate).not.toHaveBeenCalled();

    fireEvent.press(screen.getByRole('checkbox', { name: /I know PetBooker recommends/ }));
    await act(async () => {
      fireEvent.press(screen.getByText('Send request'));
    });
    expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ acceptsAgreement: true }));
  });

  it('hides the consent while the agreement is not published', async () => {
    renderScreen(<RequestAdoptionScreen />);
    await screen.findByDisplayValue('Niš');
    expect(screen.queryByText(/I know PetBooker recommends signing/)).toBeNull();
  });

  it('re-reads the agreement after a refusal, so a consent that became required appears', async () => {
    mockCreate.mockRejectedValueOnce(
      Object.assign(new ApiError('Confirm that you are willing to sign.', 422), {
        hasCode: () => false,
      })
    );
    renderScreen(<RequestAdoptionScreen />);
    await screen.findByDisplayValue('Niš');
    fillForm();
    const before = mockAgreementCalls;

    await act(async () => {
      fireEvent.press(screen.getByText('Send request'));
    });

    expect(mockShowError).toHaveBeenCalledWith('Confirm that you are willing to sign.');
    await waitFor(() => expect(mockAgreementCalls).toBeGreaterThan(before));
  });

  it('sends a member who already asked to their request instead', async () => {
    mockListing = listingFixture({
      myRequest: {
        id: 70,
        status: AdoptionRequestStatus.Pending,
        decidedAt: null,
        requester: null,
      },
    });
    renderScreen(<RequestAdoptionScreen />);

    expect(await screen.findByText("You've already asked to adopt Mila.")).toBeTruthy();
    expect(screen.queryByText('Send request')).toBeNull();
  });

  it('stops at the open-request cap', async () => {
    mockSummary = { sentOpenTowardCap: 5, maxOpenRequests: 5 };
    renderScreen(<RequestAdoptionScreen />);

    expect(await screen.findByText(/as many open adoption requests as allowed/)).toBeTruthy();
    expect(screen.queryByText('Send request')).toBeNull();
  });
  // ── The guidelines gate and the server's field rules (FE-A7) ───────────────────────────
  it('sends nothing until the member accepts the guidelines', async () => {
    mockGuidelinesOk = false;
    renderScreen(<RequestAdoptionScreen />);
    await screen.findByDisplayValue('Niš');
    fillForm();

    await act(async () => {
      fireEvent.press(screen.getByText('Send request'));
    });
    expect(mockEnsureAccepted).toHaveBeenCalled();
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("puts the server's contact rule under the message", async () => {
    mockCreate.mockRejectedValueOnce(
      new ApiError(
        'Validation failed.',
        422,
        undefined,
        ['Adoption_ContactInMessage'],
        [
          {
            field: 'Request.Message',
            code: 'Adoption_ContactInMessage',
            message: "Don't put contact details or links in your request.",
          },
        ]
      )
    );
    renderScreen(<RequestAdoptionScreen />);
    await screen.findByDisplayValue('Niš');
    fillForm();

    await act(async () => {
      fireEvent.press(screen.getByText('Send request'));
    });
    expect(
      screen.getAllByText("Don't put contact details or links in your request.").length
    ).toBeGreaterThan(0);
    // Editing the message clears it.
    fireEvent.changeText(screen.getByLabelText('Message to the giver'), MESSAGE + ' Hvala!');
    expect(screen.queryByText("Don't put contact details or links in your request.")).toBeNull();
  });

  it('shows the guidelines again when the server says they were not accepted', async () => {
    mockCreate.mockRejectedValueOnce(
      new ApiError('Accept the guidelines first.', 422, undefined, [
        'Community_GuidelinesNotAccepted',
      ])
    );
    renderScreen(<RequestAdoptionScreen />);
    await screen.findByDisplayValue('Niš');
    fillForm();

    await act(async () => {
      fireEvent.press(screen.getByText('Send request'));
    });
    expect(mockReopen).toHaveBeenCalled();
  });
});

describeBothLayouts('RequestAdoptionScreen: an offer of a temporary home', ({ renderScreen }) => {
  beforeEach(() => {
    mockListing = listingFixture({ purpose: AdoptionListingPurpose.Foster, fosterWeeks: 6 });
    // Even with the agreement published, a foster offer never asks for its consent.
    mockPublished = true;
  });

  it('asks for how many weeks, and offers no agreement consent', async () => {
    renderScreen(<RequestAdoptionScreen />);

    expect(await screen.findByText('Offer Mila a temporary home')).toBeTruthy();
    expect(screen.getByLabelText('For how many weeks can you take Mila?')).toBeTruthy();
    expect(screen.getByText('The listing asks for about 6 weeks.')).toBeTruthy();
    expect(screen.getByText(/Write down together what you agree/)).toBeTruthy();
    await waitFor(() => expect(mockAgreementCalls).toBeGreaterThan(0));
    expect(screen.queryByTestId('request-consent-slot')).toBeNull();
    expect(screen.getByText('Send offer')).toBeTruthy();
  });

  it('refuses an offer without its weeks, then sends them with no consent', async () => {
    renderScreen(<RequestAdoptionScreen />);
    await screen.findByDisplayValue('Niš');
    fillForm('Message to the lister');

    await act(async () => {
      fireEvent.press(screen.getByText('Send offer'));
    });
    expect(mockCreate).not.toHaveBeenCalled();
    expect(
      screen.getAllByText('Say for how many weeks you can take the animal (1 to 52).').length
    ).toBeGreaterThan(0);

    fireEvent.changeText(screen.getByLabelText('For how many weeks can you take Mila?'), '8');
    await act(async () => {
      fireEvent.press(screen.getByText('Send offer'));
    });
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        adoptionListingId: 12,
        fosterWeeksOffered: 8,
        acceptsAgreement: false,
      })
    );
    expect(mockShowSuccess).toHaveBeenCalledWith('Offer sent. Ana P. will be notified.');
  });
});
