import React from 'react';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { describeBothLayouts, setPlatform } from './test-utils';
import { clearCache } from '../services/cache';
import { listingFixture, requestFixture } from './adoptionFixtures';
import {
  AdoptionListingPurpose,
  AdoptionListingStatus,
  FosterProvision,
  type AdoptionListingDto,
} from '../services/adoption-listings';
import {
  AdoptionRequestStatus,
  type AdoptionRequestDto,
  type FosterStayDto,
} from '../services/adoption-requests';
import { formatDateOnly } from '../services/date-only';

/**
 * One adoption request's page (backend docs/community/adoption-frontend.md §6.3.6): who sees what,
 * the banners, the contacts once accepted with the handover card, the completed block, and the
 * actions with their disabled reasons.
 */

let mockUserId = 3;
jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    isLoggedIn: true,
    isProviderProfile: false,
    isAdmin: mockUserId === 1,
    currentUser: { id: mockUserId },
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
const mockShowSuccess = jest.fn();
jest.mock('../context/ToastContext', () => ({
  useToast: () => ({ showError: jest.fn(), showSuccess: mockShowSuccess, showToast: jest.fn() }),
}));
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({
    navigate: mockNavigate,
    replace: jest.fn(),
    canGoBack: () => true,
    goBack: jest.fn(),
    popTo: jest.fn(),
  }),
  useRoute: () => ({ key: 'k', name: 'AdoptionRequestDetail', params: { requestId: 70 } }),
  useFocusEffect: jest.fn(),
}));

let mockRequest: AdoptionRequestDto = requestFixture();
let mockListing: AdoptionListingDto = listingFixture({ isMine: true });
let mockPets: any[] = [];
const mockComplete = jest.fn(async (id: number) =>
  requestFixture({ id, status: AdoptionRequestStatus.Completed })
);
const mockExtend = jest.fn(async (_id: number, _weeks: number) => mockRequest);
const mockEnd = jest.fn(async (_id: number, _end: object) => mockRequest);
const mockCannot = jest.fn(async (_id: number, _reason: string) => mockRequest);
jest.mock('../services/adoption-requests', () => ({
  ...jest.requireActual('../services/adoption-requests'),
  getAdoptionRequest: async () => mockRequest,
  completeAdoptionRequest: (id: number) => mockComplete(id),
  extendFosterStay: (id: number, weeks: number) => mockExtend(id, weeks),
  endFosterStay: (id: number, end: object) => mockEnd(id, end),
  carerCannotContinue: (id: number, reason: string) => mockCannot(id, reason),
}));
jest.mock('../services/adoption-listings', () => ({
  ...jest.requireActual('../services/adoption-listings'),
  getAdoptionListing: async () => mockListing,
}));
jest.mock('../services/pets', () => ({
  ...jest.requireActual('../services/pets'),
  getPets: async () => mockPets,
}));
jest.mock('../services/adoption-agreement', () => ({
  ...jest.requireActual('../services/adoption-agreement'),
  getAdoptionAgreementInfo: async () => ({
    version: '1.0',
    effectiveOn: '2026-12-01',
    isDraft: false,
    published: true,
    prevailingLanguage: 'sr',
    files: [],
  }),
}));
jest.mock('../components/shared/AdoptionAgreementCard', () => {
  const { Text } = require('react-native');
  return {
    __esModule: true,
    default: ({ variant, role }: { variant: string; role?: string }) => (
      <Text>{`agreement-card:${variant}${role ? `:${role}` : ''}`}</Text>
    ),
  };
});
const mockAlert = jest.fn();
jest.mock('../services/alert', () => ({ showAlert: (...args: unknown[]) => mockAlert(...args) }));
jest.mock('../components/shared/PrivateImage', () => {
  const { Text } = require('react-native');
  return { __esModule: true, default: () => <Text>private-image</Text> };
});

const mockBlock = jest.fn(async (_member: { id: number; displayName: string }) => true);
jest.mock('../hooks/useBlockUser', () => ({ useBlockUser: () => mockBlock }));

import AdoptionRequestDetailScreen from '../screens/adoption-screen/containers/AdoptionRequestDetailScreen';

const asRequester = (over: Partial<AdoptionRequestDto> = {}) => {
  mockUserId = 9;
  mockRequest = requestFixture({ isMine: true, isForMyListing: false, ...over });
};
const accepted = {
  status: AdoptionRequestStatus.Accepted,
  decidedAt: '2026-12-03T10:00:00Z',
  requesterContact: 'marko@example.rs',
  listerContactReply: '+381 63 555 0101',
};

beforeEach(() => {
  jest.clearAllMocks();
  clearCache();
  mockUserId = 3;
  mockRequest = requestFixture();
  mockListing = listingFixture({ isMine: true });
  mockPets = [];
});
afterEach(() => setPlatform('web'));

describeBothLayouts('AdoptionRequestDetailScreen', ({ renderScreen }) => {
  it("shows the lister the requester's message, answers and adoptions, and the answer buttons", async () => {
    renderScreen(<AdoptionRequestDetailScreen />);

    expect(await screen.findByText('Request from Marko J.')).toBeTruthy();
    expect(screen.getByText(/big fenced yard/)).toBeTruthy();
    expect(screen.getByText('Fenced yard')).toBeTruthy();
    expect(screen.getByText('No adoptions through PetBooker in the last year')).toBeTruthy();
    expect(screen.getByText('Accept')).toBeTruthy();
    expect(screen.getByText('Decline')).toBeTruthy();
    // No contact before acceptance.
    expect(screen.queryByTestId('adoption-contact-card')).toBeNull();
  });

  it('disables Accept while the animal is reserved for another request', async () => {
    mockRequest.adoptionListing.status = AdoptionListingStatus.Reserved;
    renderScreen(<AdoptionRequestDetailScreen />);

    expect(
      await screen.findByText('Mila is reserved for another request. Release that request first.')
    ).toBeTruthy();
  });

  it("reveals each side's contact once accepted, with the handover card under it", async () => {
    asRequester(accepted);
    renderScreen(<AdoptionRequestDetailScreen />);

    expect(await screen.findByText('Your request for Mila')).toBeTruthy();
    expect(screen.getByText("Ana P.'s contact")).toBeTruthy();
    expect(screen.getByText('+381 63 555 0101')).toBeTruthy();
    expect(screen.getByText('Call')).toBeTruthy();
    expect(screen.getByText('You shared: marko@example.rs')).toBeTruthy();
    expect(screen.getByText('agreement-card:handover')).toBeTruthy();
    expect(screen.getByText('Withdraw request')).toBeTruthy();
    expect(screen.queryByText(/adoptions through PetBooker/)).toBeNull();
  });

  it('waits for the ready date before "Mark as adopted"', async () => {
    mockRequest = requestFixture(accepted);
    mockListing = listingFixture({ isMine: true, availableFrom: '2099-01-10' });
    renderScreen(<AdoptionRequestDetailScreen />);

    expect(await screen.findByText(/Mila can go to a new home from/)).toBeTruthy();
    expect(screen.getByText('Release')).toBeTruthy();
  });

  it('marks the adoption after the confirm', async () => {
    mockRequest = requestFixture(accepted);
    renderScreen(<AdoptionRequestDetailScreen />);
    await screen.findByText('Request from Marko J.');

    fireEvent.press(await screen.findByText('Mark as adopted'));
    const buttons = mockAlert.mock.calls.at(-1)![2] as { onPress?: () => void }[];
    await act(async () => {
      buttons.at(-1)!.onPress!();
    });
    expect(mockComplete).toHaveBeenCalledWith(70);
    expect(mockShowSuccess).toHaveBeenCalled();
  });

  it('opens a completed adoption with the next step for the adopter', async () => {
    asRequester({ ...accepted, status: AdoptionRequestStatus.Completed });
    renderScreen(<AdoptionRequestDetailScreen />);

    expect(await screen.findByText('You adopted Mila.')).toBeTruthy();
    expect(screen.getByText('agreement-card:completed:adopter')).toBeTruthy();
    fireEvent.press(screen.getByText('Add Mila to My Pets'));
    expect(mockNavigate).toHaveBeenCalledWith('AddPet', {
      fromAdoptionListingId: 12,
      goBackOnSave: true,
    });
  });

  it('offers the giver to remove the pet only while it is still theirs', async () => {
    mockRequest = requestFixture({ ...accepted, status: AdoptionRequestStatus.Completed });
    mockListing = listingFixture({ isMine: true, petId: 4 });
    mockPets = [{ id: '4', name: 'Mila', photos: [] }];
    renderScreen(<AdoptionRequestDetailScreen />);

    expect(await screen.findByText('Mila found a home with Marko J.')).toBeTruthy();
    expect(screen.getByText('agreement-card:completed:giver')).toBeTruthy();
    expect(await screen.findByText('Remove from My Pets')).toBeTruthy();
    expect(screen.getByText('Mila is still in your pets.')).toBeTruthy();
  });

  it('does not offer removing a pet that is gone', async () => {
    mockRequest = requestFixture({ ...accepted, status: AdoptionRequestStatus.Completed });
    mockListing = listingFixture({ isMine: true, petId: 4 });
    renderScreen(<AdoptionRequestDetailScreen />);

    await screen.findByText('Mila found a home with Marko J.');
    expect(screen.queryByText('Remove from My Pets')).toBeNull();
  });

  it('warns the requester of a taken-down listing, and shows no title for it', async () => {
    asRequester();
    mockRequest.adoptionListing = {
      ...mockRequest.adoptionListing,
      title: null,
      name: null,
      city: null,
      photoUrl: null,
      takenDown: true,
    };
    renderScreen(<AdoptionRequestDetailScreen />);

    expect(await screen.findByText(/Moderators removed this listing/)).toBeTruthy();
    expect(screen.getByText('Listing removed by moderators')).toBeTruthy();
  });

  it('tells the lister their listing was taken down', async () => {
    mockRequest.adoptionListing.takenDown = true;
    renderScreen(<AdoptionRequestDetailScreen />);
    expect(await screen.findByText(/Moderators took your listing down/)).toBeTruthy();
  });

  it('shows no texts of a request moderators closed', async () => {
    mockRequest = requestFixture({
      closedByModerator: true,
      status: AdoptionRequestStatus.Closed,
      message: null,
      city: null,
    });
    renderScreen(<AdoptionRequestDetailScreen />);

    expect(await screen.findByText(/Moderators closed this request/)).toBeTruthy();
    expect(screen.queryByTestId('adoption-request-answers')).toBeNull();
  });

  it('says why the answers of an old request are gone', async () => {
    mockRequest = requestFixture({
      answersWithheld: true,
      status: AdoptionRequestStatus.Declined,
      message: null,
    });
    renderScreen(<AdoptionRequestDetailScreen />);
    expect(await screen.findByText(/ended more than 30 days ago/)).toBeTruthy();
  });

  it('notes the agreement version the requester confirmed', async () => {
    mockRequest = requestFixture({ acceptsAgreement: true, agreementVersion: '1.0' });
    renderScreen(<AdoptionRequestDetailScreen />);
    expect(await screen.findByText(/Willing to sign the agreement \(version 1\.0\)/)).toBeTruthy();
  });

  it('gives an admin a read-only page', async () => {
    mockUserId = 1;
    mockRequest = requestFixture({ isForMyListing: false });
    renderScreen(<AdoptionRequestDetailScreen />);

    expect(await screen.findByText('Adoption request')).toBeTruthy();
    expect(screen.queryByText('Accept')).toBeNull();
    expect(screen.queryByText('Withdraw request')).toBeNull();
  });
  // ── Report and block (FE-A7) ──────────────────────────────────────────────────────────
  const openActions = () => {
    const more = screen.queryByLabelText('More actions');
    if (more) fireEvent.press(more);
  };

  it('lets the lister report the request and block the requester', async () => {
    renderScreen(<AdoptionRequestDetailScreen />);
    await screen.findByText('Request from Marko J.');

    openActions();
    expect(screen.queryByText('Report listing')).toBeNull();
    expect(screen.getByText('Block Marko J.')).toBeTruthy();
    fireEvent.press(screen.getByText('Report this request'));
    expect(await screen.findByText('Report Marko J.')).toBeTruthy();
  });

  it('lets the requester report the listing too, and block the giver', async () => {
    asRequester();
    renderScreen(<AdoptionRequestDetailScreen />);
    await screen.findByText('Your request for Mila');

    openActions();
    expect(screen.getByText('Report listing')).toBeTruthy();
    fireEvent.press(screen.getByText('Block Ana P.'));
    await waitFor(() =>
      expect(mockBlock).toHaveBeenCalledWith({ id: 3, displayName: 'Ana P.', avatarUrl: null })
    );
  });

  it('offers Report from the safety banner of a taken-down listing', async () => {
    asRequester();
    mockRequest.adoptionListing = { ...mockRequest.adoptionListing, takenDown: true };
    renderScreen(<AdoptionRequestDetailScreen />);
    await screen.findByText(/Moderators removed this listing/);

    fireEvent.press(screen.getByText('Report'));
    expect(await screen.findByText('Report Ana P.')).toBeTruthy();
  });

  it('gives an admin no report or block', async () => {
    mockUserId = 1;
    mockRequest = requestFixture({ isForMyListing: false });
    renderScreen(<AdoptionRequestDetailScreen />);
    await screen.findByText('Adoption request');
    expect(screen.queryByLabelText('More actions')).toBeNull();
    expect(screen.queryByText('Report this request')).toBeNull();
  });
});

// ── Fostering (FE-FO2): an offer of a temporary home that became a stay ───────────────────────

const inDays = (n: number) => formatDateOnly(new Date(Date.now() + n * 86_400_000));
const fosterStay = (over: Partial<FosterStayDto> = {}): FosterStayDto => ({
  startedOn: inDays(-30),
  until: inDays(5),
  endedAt: null,
  outcome: null,
  endNote: null,
  carerCannotContinueAt: null,
  carerCannotContinueReason: null,
  inProgress: true,
  ...over,
});
/** Mila is with Marko J. on a temporary home: the request as its lister (Ana P.) reads it. */
const stayRequest = (over: Partial<AdoptionRequestDto> = {}): AdoptionRequestDto => {
  const base = requestFixture({
    status: AdoptionRequestStatus.Completed,
    decidedAt: '2026-11-10T10:00:00Z',
    requesterContact: 'marko@example.rs',
    listerContactReply: '+381 63 555 0101',
    fosterWeeksOffered: 8,
    stay: fosterStay(),
  });
  return {
    ...base,
    adoptionListing: {
      ...base.adoptionListing,
      purpose: AdoptionListingPurpose.Foster,
      fosterWeeks: 6,
      status: AdoptionListingStatus.Fostered,
    },
    ...over,
  };
};
const fosterListing = (over: Partial<AdoptionListingDto> = {}) =>
  listingFixture({
    isMine: true,
    purpose: AdoptionListingPurpose.Foster,
    fosterWeeks: 6,
    fosterProvides: FosterProvision.Food,
    fosterMayAdopt: true,
    status: AdoptionListingStatus.Fostered,
    ...over,
  });

describeBothLayouts('AdoptionRequestDetailScreen: a foster stay', ({ renderScreen }) => {
  beforeEach(() => {
    mockRequest = stayRequest();
    mockListing = fosterListing();
  });

  it('shows the lister the stay, not an adoption, with the days left and what they provide', async () => {
    renderScreen(<AdoptionRequestDetailScreen />);

    expect(await screen.findByText('Offer from Marko J.')).toBeTruthy();
    expect(screen.getByTestId('foster-stay-block')).toBeTruthy();
    expect(screen.getByText('Mila is staying with Marko J.')).toBeTruthy();
    expect(screen.getByText('Ends in 5 days')).toBeTruthy();
    expect(screen.getAllByText('Stay in progress').length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.getByText('Food')).toBeTruthy());
    // The weeks the carer offered lead the answers.
    expect(screen.getByText('Can take the animal for')).toBeTruthy();
    expect(screen.getByText('About 8 weeks')).toBeTruthy();
    // No adoption's completed block, and no agreement card: no fostering agreement exists.
    expect(screen.queryByTestId('adoption-completed')).toBeNull();
    expect(screen.queryByText(/agreement-card/)).toBeNull();
    expect(screen.getByTestId('foster-agree-notice')).toBeTruthy();
  });

  it('lets the lister extend the stay by the weeks chosen', async () => {
    renderScreen(<AdoptionRequestDetailScreen />);
    fireEvent.press(await screen.findByText('Extend the stay'));

    const dialog = screen.getByTestId('extend-stay-dialog');
    expect(screen.getByText('+4 weeks')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('One week more'));
    expect(screen.getByText('+5 weeks')).toBeTruthy();
    await act(async () => {
      fireEvent.press(within(dialog).getAllByText('Extend the stay').at(-1)!);
    });
    expect(mockExtend).toHaveBeenCalledWith(70, 5);
    expect(mockShowSuccess).toHaveBeenCalledWith('The stay was extended');
  });

  it('ends the stay with the animal back and the listing open, or with the carer keeping it', async () => {
    renderScreen(<AdoptionRequestDetailScreen />);
    fireEvent.press(await screen.findByText('End the stay'));

    let dialog = screen.getByTestId('end-stay-dialog');
    expect(within(dialog).getByRole('checkbox', { name: 'Keep the listing open' })).toBeTruthy();
    fireEvent.changeText(
      within(dialog).getByLabelText('Note for Marko J. (optional)'),
      ' Thank you! '
    );
    await act(async () => {
      fireEvent.press(within(dialog).getAllByText('End the stay').at(-1)!);
    });
    expect(mockEnd).toHaveBeenCalledWith(70, { outcome: 0, relist: true, note: 'Thank you!' });

    fireEvent.press(screen.getByText('End the stay'));
    dialog = screen.getByTestId('end-stay-dialog');
    fireEvent.press(within(dialog).getByText('Marko J. keeps the animal'));
    expect(within(dialog).queryByRole('checkbox')).toBeNull();
    expect(within(dialog).getByText(/becomes the pet of Marko J\./)).toBeTruthy();
    await act(async () => {
      fireEvent.press(within(dialog).getAllByText('End the stay').at(-1)!);
    });
    expect(mockEnd).toHaveBeenLastCalledWith(70, { outcome: 1, relist: false, note: null });
  });

  it('offers no "keeps the animal" where the listing doesn’t allow it', async () => {
    mockListing = fosterListing({ fosterMayAdopt: false });
    renderScreen(<AdoptionRequestDetailScreen />);
    await waitFor(() => expect(screen.getByText('Food')).toBeTruthy());
    fireEvent.press(screen.getByText('End the stay'));
    expect(screen.queryByText('Marko J. keeps the animal')).toBeNull();
  });

  it('tells the lister when the carer can’t continue', async () => {
    mockRequest = stayRequest({
      stay: fosterStay({
        carerCannotContinueAt: '2026-12-10T10:00:00Z',
        carerCannotContinueReason: 'We are moving abroad.',
      }),
    });
    renderScreen(<AdoptionRequestDetailScreen />);
    expect(await screen.findByTestId('stay-cannot-continue')).toBeTruthy();
    expect(screen.getByText(/We are moving abroad\./)).toBeTruthy();
  });

  it('lets the carer say once, with a reason, that they can’t continue', async () => {
    mockUserId = 9;
    mockRequest = stayRequest({ isMine: true, isForMyListing: false });
    renderScreen(<AdoptionRequestDetailScreen />);

    expect(await screen.findByText('Your offer for Mila')).toBeTruthy();
    expect(screen.getByText('Mila is staying with you')).toBeTruthy();
    expect(screen.queryByText('Extend the stay')).toBeNull();
    expect(screen.queryByText('End the stay')).toBeNull();
    expect(screen.getByText('Only Ana P. can end the stay.')).toBeTruthy();

    fireEvent.press(screen.getByText("I can't continue"));
    const dialog = screen.getByTestId('cannot-continue-dialog');
    fireEvent.changeText(within(dialog).getByLabelText('Why?'), 'Too busy');
    await act(async () => {
      fireEvent.press(within(dialog).getByText('Tell Ana P.'));
    });
    expect(within(dialog).getByText('Tell the lister why (10 to 500 characters).')).toBeTruthy();
    expect(mockCannot).not.toHaveBeenCalled();

    fireEvent.changeText(within(dialog).getByLabelText('Why?'), ' We are moving abroad. ');
    await act(async () => {
      fireEvent.press(within(dialog).getByText('Tell Ana P.'));
    });
    expect(mockCannot).toHaveBeenCalledWith(70, 'We are moving abroad.');
  });

  it('shows an ended stay with how it ended and the lister’s note, and nothing to do', async () => {
    mockRequest = stayRequest({
      status: AdoptionRequestStatus.Ended,
      requesterContact: null,
      listerContactReply: null,
      stay: fosterStay({
        inProgress: false,
        endedAt: '2026-12-12T10:00:00Z',
        outcome: 0,
        endNote: 'Thank you for everything.',
      }),
    });
    mockListing = fosterListing({ status: AdoptionListingStatus.Available });
    renderScreen(<AdoptionRequestDetailScreen />);

    expect(await screen.findByText('The stay has ended')).toBeTruthy();
    expect(screen.getByText('Returned')).toBeTruthy();
    expect(screen.getByText('Stay ended')).toBeTruthy();
    expect(screen.getByText('Note from Ana P.: Thank you for everything.')).toBeTruthy();
    expect(screen.queryByText('Extend the stay')).toBeNull();
    expect(screen.queryByText("I can't continue")).toBeNull();
  });

  it('shows a stay the carer kept as an adoption, still without the agreement card', async () => {
    mockUserId = 9;
    mockRequest = stayRequest({
      isMine: true,
      isForMyListing: false,
      stay: fosterStay({ inProgress: false, endedAt: '2026-12-12T10:00:00Z', outcome: 1 }),
    });
    renderScreen(<AdoptionRequestDetailScreen />);
    expect(await screen.findByTestId('adoption-completed')).toBeTruthy();
    expect(screen.getByText('Kept by the carer')).toBeTruthy();
    expect(screen.queryByText(/agreement-card/)).toBeNull();
  });
});
