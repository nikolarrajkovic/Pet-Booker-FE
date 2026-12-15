import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { describeBothLayouts, setPlatform, withProviders } from './test-utils';
import { clearCache } from '../services/cache';
import { ApiError } from '../services/http';
import type { ContentReportDto } from '../services/content-reports';

/**
 * The admin reports queue (backend docs/community/forum.md §6.3, §4.9, BE-M2): the cases, the
 * decision dialog per kind of content, dismiss, the race with another admin, single reports.
 */

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    isLoggedIn: true,
    isAdmin: true,
    isProviderProfile: false,
    currentUser: { id: 1 },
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
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({
    navigate: mockNavigate,
    canGoBack: () => true,
    goBack: jest.fn(),
    getState: () => ({ routeNames: ['AdoptionListingDetail', 'AdminContentReports'] }),
  }),
  useRoute: () => ({ name: 'AdminContentReports', key: 'k', params: {} }),
  useFocusEffect: jest.fn(),
}));
type AlertButton = { text: string; onPress?: () => unknown };
const mockAlert = jest.fn((..._a: unknown[]) => undefined);
jest.mock('../services/alert', () => ({ showAlert: (...a: unknown[]) => mockAlert(...a) }));
jest.mock('../components/shared/PrivateImage', () => {
  const { Text } = require('react-native');
  return { __esModule: true, default: () => <Text>private-image</Text> };
});

const report = (over: Partial<ContentReportDto> = {}): ContentReportDto => ({
  id: 31,
  targetType: 0,
  targetId: 12,
  reason: 3,
  details: null,
  status: 0,
  resolution: null,
  createdAt: '2026-12-05T10:00:00Z',
  resolvedAt: null,
  isAutomatic: false,
  isPriority: false,
  reporter: { id: 4, displayName: 'Ivana K.', avatarUrl: null },
  reportedUser: { id: 3, displayName: 'Ana P.', avatarUrl: null },
  contentSnapshot: 'Mila traži dom. Cena 5000 din.',
  resolutionNote: null,
  resolvedBy: null,
  moderationActionId: null,
  groupReportCount: 2,
  groupReasons: [3, 2],
  isOverdue: true,
  target: {
    type: 0,
    id: 12,
    title: 'Mila traži dom',
    excerpt: 'Cena 5000 din.',
    isHidden: false,
    hiddenSource: null,
    isDeleted: false,
    forumTopicId: null,
    author: { id: 3, displayName: 'Ana P.', avatarUrl: null },
    heldPhotoSrcs: [],
  },
  ...over,
});

let mockOpen: ContentReportDto[] = [];
const mockQueries: any[] = [];
jest.mock('../services/content-reports', () => ({
  ...jest.requireActual('../services/content-reports'),
  getContentReportsPage: async (q: any) => {
    mockQueries.push(q);
    const items =
      q.view === 2
        ? [report({ id: 32 }), report({ id: 31, reason: 2, details: 'Hurts the dog' })]
        : q.status === 0
          ? mockOpen
          : [];
    return {
      items,
      totalItems: items.length,
      totalPages: 1,
      currentPage: 1,
      itemsPerPage: 20,
      hasNextPage: false,
    };
  },
  countContentReports: async (status: number) => (status === 0 ? mockOpen.length : 0),
}));
const mockResolve = jest.fn(async (_id: number, _input: object) => undefined);
const mockDismiss = jest.fn(async (_id: number, _note?: string) => undefined);
jest.mock('../services/admin', () => ({
  ...jest.requireActual('../services/admin'),
  resolveContentReport: (id: number, input: object) => mockResolve(id, input),
  dismissContentReport: (id: number, note?: string) => mockDismiss(id, note),
}));

import AdminReportsScreen from '../screens/admin-reports-screen/containers/AdminReportsScreen';

beforeEach(() => {
  jest.clearAllMocks();
  clearCache();
  mockQueries.length = 0;
  mockOpen = [report()];
});
afterEach(() => setPlatform('web'));

describeBothLayouts('AdminReportsScreen', ({ renderScreen }) => {
  it('asks for the open cases, oldest first, and shows what the case is about', async () => {
    renderScreen(<AdminReportsScreen />);

    expect(await screen.findByText('Mila traži dom')).toBeTruthy();
    expect(mockQueries[0]).toMatchObject({ view: 1, status: 0, order: 0 });
    expect(screen.getAllByText('Adoption listing').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Selling animals').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Animal cruelty').length).toBeGreaterThan(0);
    expect(screen.getByText('Overdue')).toBeTruthy();
    expect(screen.getAllByText(/2 reports/).length).toBeGreaterThan(0);
  });

  it('hides with a reason the author reads', async () => {
    renderScreen(<AdminReportsScreen />);
    await screen.findByText('Mila traži dom');

    fireEvent.press(screen.getByText('Resolve'));
    expect(screen.getByText('Decide this report')).toBeTruthy();
    expect(screen.getByText(/leaves the public list until the lister edits it/)).toBeTruthy();
    fireEvent.press(screen.getAllByText('Hide').at(-1)!);
    expect(screen.getByText('Write at least 10 characters.')).toBeTruthy();
    expect(mockResolve).not.toHaveBeenCalled();

    fireEvent.changeText(screen.getByLabelText('Reason (shown to the author)'), 'Asks for money.');
    await act(async () => {
      fireEvent.press(screen.getAllByText('Hide').at(-1)!);
    });
    expect(mockResolve).toHaveBeenCalledWith(31, {
      resolution: 0,
      reason: 'Asks for money.',
      note: null,
      keepEvidence: undefined,
    });
    expect(mockShowSuccess).toHaveBeenCalledWith('Decision saved');
    await waitFor(() => expect(screen.queryByText('Mila traži dom')).toBeNull());
  });

  it('keeps the photos as evidence by default on a cruelty case being deleted', async () => {
    renderScreen(<AdminReportsScreen />);
    await screen.findByText('Mila traži dom');

    fireEvent.press(screen.getByText('Resolve'));
    fireEvent.press(screen.getByText('Delete'));
    const box = screen.getByLabelText('Keep photos as evidence');
    expect(box.props.accessibilityState).toMatchObject({ checked: true });
    fireEvent.changeText(
      screen.getByLabelText('Reason (shown to the author)'),
      'Cruel to the dog.'
    );
    await act(async () => {
      fireEvent.press(screen.getAllByText('Delete').at(-1)!);
    });
    expect(mockResolve).toHaveBeenCalledWith(
      31,
      expect.objectContaining({ resolution: 1, keepEvidence: true })
    );
  });

  it('offers only "No further action" on deleted content', async () => {
    mockOpen = [report({ target: { ...report().target!, isDeleted: true } })];
    renderScreen(<AdminReportsScreen />);
    await screen.findByText('Mila traži dom');

    fireEvent.press(screen.getByText('Resolve'));
    expect(screen.getByText('The content was deleted. Only dismissing is possible.')).toBeTruthy();
    expect(screen.queryByText('Hide')).toBeNull();
    await act(async () => {
      fireEvent.press(screen.getAllByText('No further action').at(-1)!);
    });
    expect(mockResolve).toHaveBeenCalledWith(
      31,
      expect.objectContaining({ resolution: 2, reason: null })
    );
  });

  it('dismisses after a confirmation', async () => {
    renderScreen(<AdminReportsScreen />);
    await screen.findByText('Mila traži dom');

    fireEvent.press(screen.getByText('Dismiss'));
    const buttons = mockAlert.mock.calls[0][2] as AlertButton[];
    await act(async () => {
      await buttons.find((b) => b.text === 'Dismiss')!.onPress!();
    });
    expect(mockDismiss).toHaveBeenCalledWith(31, undefined);
  });

  it('reloads when another admin decided first', async () => {
    mockResolve.mockRejectedValueOnce(
      Object.assign(new ApiError('This report has already been decided.', 400), {
        hasCode: (c: string) => c === 'Error_ContentReportNoLongerOpen',
      })
    );
    renderScreen(<AdminReportsScreen />);
    await screen.findByText('Mila traži dom');
    const before = mockQueries.length;

    fireEvent.press(screen.getByText('Resolve'));
    fireEvent.changeText(screen.getByLabelText('Reason (shown to the author)'), 'Asks for money.');
    await act(async () => {
      fireEvent.press(screen.getAllByText('Hide').at(-1)!);
    });
    expect(mockShowError).toHaveBeenCalledWith('This report has already been decided.');
    await waitFor(() => expect(mockQueries.length).toBeGreaterThan(before));
    expect(screen.queryByText('Decide this report')).toBeNull();
  });

  it('lists the single reports of a case and opens the listing', async () => {
    renderScreen(<AdminReportsScreen />);
    await screen.findByText('Mila traži dom');

    fireEvent.press(screen.getByText(/Show reports/));
    expect(await screen.findByText('Hurts the dog')).toBeTruthy();
    expect(mockQueries.at(-1)).toMatchObject({ view: 2, targetType: 0, targetId: 12 });

    fireEvent.press(screen.getByText('View'));
    expect(mockNavigate).toHaveBeenCalledWith('AdoptionListingDetail', { listingId: 12 });
  });

  it('says when nothing waits', async () => {
    mockOpen = [];
    renderScreen(<AdminReportsScreen />);
    expect(await screen.findByText('No reports are waiting.')).toBeTruthy();
  });
});

// With the full sidebar a 1024px window left the queue's reasons and author columns under 70px,
// and the chips ran into the next column (local member run, 2026-12-15). Below 1200px they move
// under the row, as on a tablet; from 1200px the row is a full table again.
describe('AdminReportsScreen on a narrow desktop window', () => {
  const atWidth = (width: number) => {
    setPlatform('web');
    jest.spyOn(require('react-native'), 'useWindowDimensions').mockReturnValue({
      width,
      height: 800,
      scale: 2,
      fontScale: 1,
    });
    render(withProviders(<AdminReportsScreen />));
  };
  afterEach(() => jest.restoreAllMocks());

  it('moves the reasons and the author under the row at 1024px', async () => {
    atWidth(1024);
    expect(await screen.findByText('Mila traži dom')).toBeTruthy();
    expect(screen.queryByText('Reasons')).toBeNull();
    expect(screen.queryByText('Author')).toBeNull();
    expect(screen.getAllByText('Selling animals').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Ana P.').length).toBeGreaterThan(0);
  });

  it('shows every column from 1200px', async () => {
    atWidth(1200);
    expect(await screen.findByText('Mila traži dom')).toBeTruthy();
    expect(screen.getByText('Reasons')).toBeTruthy();
    expect(screen.getByText('Author')).toBeTruthy();
  });
});
