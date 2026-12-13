import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { withProviders } from './test-utils';
import { listingFixture } from './adoptionFixtures';
import { AdoptionListingStatus } from '../services/adoption-listings';
import { AdoptionRequestStatus } from '../services/adoption-requests';

/**
 * The lister's panel on their own listing (backend docs/community/adoption-frontend.md §4.1, §4.2):
 * the banner for each state, and only the actions the API would take.
 */

jest.mock('../context/LocaleContext', () => {
  const { translate } = jest.requireActual('../i18n');
  const value = {
    t: (key: string, params?: Record<string, unknown>) => translate('en', key, params),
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
const pressAlertButton = async (text: string) => {
  const buttons = mockAlert.mock.calls.at(-1)![2] as AlertButton[];
  await act(async () => {
    await buttons.find((b) => b.text === text)!.onPress!();
  });
};

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate }),
}));

const mockWithdraw = jest.fn(async (id: number) => listingFixture({ id, status: 3 }));
const mockDelete = jest.fn(async (_id: number) => undefined);
const mockComplete = jest.fn(async (_id: number) => ({}));
const mockConfirm = jest.fn(async (id: number) =>
  listingFixture({ id, isMine: true, lastConfirmedAt: '2026-12-06T09:00:00Z' })
);
jest.mock('../services/adoption-listings', () => ({
  ...jest.requireActual('../services/adoption-listings'),
  withdrawAdoptionListing: (id: number) => mockWithdraw(id),
  deleteAdoptionListing: (id: number) => mockDelete(id),
  confirmAdoptionListing: (id: number) => mockConfirm(id),
}));
jest.mock('../services/adoption-requests', () => ({
  ...jest.requireActual('../services/adoption-requests'),
  completeAdoptionRequest: (id: number) => mockComplete(id),
}));

import OwnerListingPanel from '../screens/adoption-screen/components/OwnerListingPanel';

const TODAY = '2026-12-06';
const onChanged = jest.fn();
const onDeleted = jest.fn();
const renderPanel = (over: Parameters<typeof listingFixture>[0] = {}) =>
  render(
    withProviders(
      <OwnerListingPanel
        listing={listingFixture({ isMine: true, openRequestCount: 0, ...over })}
        today={TODAY}
        onChanged={onChanged}
        onDeleted={onDeleted}
      />
    )
  );

const reserved = (over: Parameters<typeof listingFixture>[0] = {}) =>
  renderPanel({
    status: AdoptionListingStatus.Reserved,
    openRequestCount: 1,
    acceptedRequest: {
      id: 55,
      status: AdoptionRequestStatus.Accepted,
      decidedAt: '2026-12-02T10:00:00Z',
      requester: { id: 9, displayName: 'Marko J.', avatarUrl: null },
    },
    ...over,
  });

beforeEach(() => jest.clearAllMocks());

it('says a live listing is live, and offers Edit, Withdraw and Delete', () => {
  renderPanel();

  expect(screen.getByText('Live: people can ask to adopt Mila.')).toBeTruthy();
  expect(screen.getByText('Edit')).toBeTruthy();
  expect(screen.getByText('Withdraw')).toBeTruthy();
  expect(screen.getByText('Delete')).toBeTruthy();
  expect(screen.queryByText('Mark as adopted')).toBeNull();
  expect(screen.queryByText('List again')).toBeNull();
});

it('names why a moderator declined it', () => {
  renderPanel({ approvalStatus: 2, declineReason: 'Asks for a fee.' });

  // The reason's own full stop isn't doubled.
  expect(
    screen.getByText(
      'A moderator declined this listing: Asks for a fee. Edit it and save to send it for review again.'
    )
  ).toBeTruthy();
});

it('keeps a reason that ends in a letter whole', () => {
  renderPanel({ takenDown: true, approvalStatus: 2, declineReason: 'Sells animals' });

  expect(screen.getByText(/took this listing down: Sells animals\. It stays closed/)).toBeTruthy();
});

it('withdraws after a confirmation', async () => {
  renderPanel();

  fireEvent.press(screen.getByText('Withdraw'));
  expect(mockAlert).toHaveBeenCalledWith(
    'Withdraw this listing?',
    expect.stringContaining('Mila leaves the list'),
    expect.any(Array)
  );
  await pressAlertButton('Withdraw');

  expect(mockWithdraw).toHaveBeenCalledWith(12);
  expect(mockShowSuccess).toHaveBeenCalledWith('Listing withdrawn');
  expect(onChanged).toHaveBeenCalled();
});

it('deletes after a confirmation and leaves the page', async () => {
  renderPanel();

  fireEvent.press(screen.getByText('Delete'));
  await pressAlertButton('Delete');

  expect(mockDelete).toHaveBeenCalledWith(12);
  expect(onDeleted).toHaveBeenCalled();
});

it('does not offer Delete while people wait for an answer', () => {
  renderPanel({ openRequestCount: 2 });

  expect(screen.queryByText('Delete')).toBeNull();
  expect(screen.getByText('See requests (2)')).toBeTruthy();
});

it('marks a reserved animal adopted, completing the accepted request', async () => {
  reserved();

  expect(screen.getByText('Reserved for Marko J. — new requests are paused.')).toBeTruthy();
  fireEvent.press(screen.getByText('Mark as adopted'));
  expect(mockAlert.mock.calls.at(-1)![1]).toContain('Mila is marked as adopted by Marko J.');
  await pressAlertButton('Mark as adopted');

  expect(mockComplete).toHaveBeenCalledWith(55);
  expect(mockShowSuccess).toHaveBeenCalledWith('Marked as adopted');
});

it('holds Mark as adopted until the animal may leave', () => {
  reserved({ availableFrom: '2027-01-15' });

  expect(screen.getByText(/Mila can go to a new home from Jan 15, 2027/)).toBeTruthy();
  fireEvent.press(screen.getByText('Mark as adopted'));
  expect(mockAlert).not.toHaveBeenCalled();
});

it('offers List again, and nothing else, once it is closed', () => {
  renderPanel({ status: AdoptionListingStatus.Adopted, closedAt: '2026-12-04T10:00:00Z' });

  expect(screen.getByText('Mila found a home on Dec 4, 2026.')).toBeTruthy();
  expect(screen.queryByText('Edit')).toBeNull();
  expect(screen.queryByText('Withdraw')).toBeNull();
  expect(screen.queryByText('Delete')).toBeNull();
  fireEvent.press(screen.getByText('List again'));
  expect(mockNavigate).toHaveBeenCalledWith('CreateAdoptionListing', { fromListingId: 12 });
});

it('shows a taken-down listing as closed for good', () => {
  renderPanel({ takenDown: true, approvalStatus: 2, declineReason: 'Sale' });

  expect(screen.getByText(/Moderators took this listing down: Sale/)).toBeTruthy();
  expect(screen.queryByText('Edit')).toBeNull();
  expect(screen.queryByText('Delete')).toBeNull();
});

describe('still available (FE-A8)', () => {
  it('says when a live listing was last confirmed, and asks nothing before 30 days', () => {
    renderPanel({ lastConfirmedAt: '2026-11-20T09:00:00Z' });

    expect(screen.getByTestId('owner-listing-freshness')).toHaveTextContent(
      /^Last confirmed as still available on /
    );
    expect(screen.queryByText('Still available')).toBeNull();
  });

  it('asks from 30 days, with the date it leaves the list, and confirms in one press', async () => {
    renderPanel({ lastConfirmedAt: '2026-11-05T09:00:00Z', confirmBy: '2026-12-20T09:00:00Z' });

    expect(screen.getByTestId('owner-listing-freshness')).toHaveTextContent(
      /^Is Mila still looking for a home\? Confirm it by .+, or the listing leaves the list/
    );
    await act(async () => {
      fireEvent.press(screen.getByText('Still available'));
    });

    expect(mockAlert).not.toHaveBeenCalled();
    expect(mockConfirm).toHaveBeenCalledWith(12);
    expect(mockShowSuccess).toHaveBeenCalledWith('Thanks: Mila stays in the list.');
    expect(onChanged).toHaveBeenCalledWith(
      expect.objectContaining({ id: 12, lastConfirmedAt: '2026-12-06T09:00:00Z' })
    );
  });

  it('says a listing unconfirmed for 45 days is hidden, with the server deciding', () => {
    renderPanel({ lastConfirmedAt: '2026-10-22T09:00:00Z', isUnconfirmed: true });

    expect(
      screen.getByText(/^Hidden from the list: it hasn't been confirmed for 45 days/)
    ).toBeTruthy();
    expect(screen.queryByTestId('owner-listing-freshness')).toBeNull();
    expect(screen.getByText('Still available')).toBeTruthy();
  });

  it('never asks about a reserved listing', () => {
    reserved({ lastConfirmedAt: '2026-09-01T09:00:00Z' });
    expect(screen.queryByText('Still available')).toBeNull();
    expect(screen.queryByTestId('owner-listing-freshness')).toBeNull();
  });
});

it('says what went wrong when an action fails', async () => {
  mockWithdraw.mockRejectedValueOnce(new Error('Network down'));
  renderPanel();

  fireEvent.press(screen.getByText('Withdraw'));
  await pressAlertButton('Withdraw');

  expect(mockShowError).toHaveBeenCalled();
  expect(onChanged).not.toHaveBeenCalled();
});

// FE-FO1 (backend docs/community/fostering.md §5.2): a foster listing's panel.
describe('OwnerListingPanel — fostering', () => {
  beforeEach(() => jest.clearAllMocks());

  it('marks the move-in on a reserved foster listing, without waiting for a found-animal hold', async () => {
    renderPanel({
      purpose: 1,
      fosterWeeks: 6,
      fosterMayAdopt: true,
      status: AdoptionListingStatus.Reserved,
      foundHoldUntil: '2026-12-20',
      openRequestCount: 1,
      acceptedRequest: {
        id: 40,
        status: AdoptionRequestStatus.Accepted,
        decidedAt: null,
        requester: { id: 9, displayName: 'Iva K.', avatarUrl: null },
      },
    });

    expect(screen.getByText('Reserved for Iva K. — new offers are paused.')).toBeTruthy();
    expect(screen.getByText('See offers (1)')).toBeTruthy();
    fireEvent.press(screen.getByText('Mark as moved in'));
    expect(mockAlert.mock.calls.at(-1)![0]).toBe('Has the animal moved in?');
    await pressAlertButton('Mark as moved in');
    expect(mockComplete).toHaveBeenCalledWith(40);
    expect(mockShowSuccess).toHaveBeenCalledWith('The stay has started');
  });

  it('says where the animal is staying, opens the stay, and offers no Withdraw or Delete', () => {
    renderPanel({
      name: 'Maza',
      purpose: 1,
      fosterWeeks: 6,
      fosterMayAdopt: true,
      status: AdoptionListingStatus.Fostered,
      stayUntil: '2027-01-24',
      acceptedRequest: {
        id: 41,
        status: AdoptionRequestStatus.Completed,
        decidedAt: null,
        requester: { id: 9, displayName: 'Iva K.', avatarUrl: null },
      },
    });

    expect(screen.getByText(/Maza is staying with Iva K\. until/)).toBeTruthy();
    expect(screen.getByText('Open the stay')).toBeTruthy();
    expect(screen.getByText('Edit')).toBeTruthy();
    expect(screen.queryByText('Withdraw')).toBeNull();
    expect(screen.queryByText('Delete')).toBeNull();
    expect(screen.queryByText('Mark as moved in')).toBeNull();
  });

  it('words a live foster listing as an offer of a temporary home', () => {
    renderPanel({ name: 'Maza', purpose: 1, fosterWeeks: 6, fosterMayAdopt: true });
    expect(screen.getByText('Live: people can offer a temporary home (Maza).')).toBeTruthy();
  });
});
