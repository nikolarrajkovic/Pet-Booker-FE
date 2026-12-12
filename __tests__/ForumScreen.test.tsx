import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { describeBothLayouts, setPlatform } from './test-utils';
import { clearCache } from '../services/cache';
import { topicRow } from './forumFixtures';

/**
 * The forum list (backend docs/community/forum.md §6.3, FE-F1): every filter asked of the server,
 * the category and My topics in the address, cards that are links, and New topic through the
 * Community action.
 */

let mockAuth: any = {
  isLoggedIn: true,
  isProviderProfile: false,
  isAdmin: false,
  currentUser: { id: 7 },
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

const mockCommunityAction = jest.fn((action: () => void, _options?: object) => action());
jest.mock('../hooks/useCommunityAction', () => ({ useCommunityAction: () => mockCommunityAction }));
jest.mock('../components/community/NoticeContactLine', () => {
  const { Text } = require('react-native');
  return { __esModule: true, default: () => <Text>notice-contact-line</Text> };
});

const mockNavigate = jest.fn();
const mockSetParams = jest.fn();
let mockParams: any = {};
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({
    navigate: mockNavigate,
    setParams: mockSetParams,
    canGoBack: () => false,
    goBack: jest.fn(),
  }),
  useRoute: () => ({ name: 'Forum', key: 'k', params: mockParams }),
  useFocusEffect: jest.fn(),
}));

let mockItems = [
  topicRow(),
  topicRow({ id: 10, title: 'Cat food', isMine: true, unreadReplyCount: 2 }),
];
const mockGetPage = jest.fn(async (_q: any) => ({
  items: mockItems,
  totalItems: mockItems.length,
  totalPages: 1,
  currentPage: 1,
  itemsPerPage: 20,
  hasNextPage: false,
}));
jest.mock('../services/forum', () => ({
  ...jest.requireActual('../services/forum'),
  getForumTopicsPage: (q: any) => mockGetPage(q),
}));

import ForumScreen from '../screens/forum-screen/containers/ForumScreen';

const lastQuery = () => mockGetPage.mock.calls[mockGetPage.mock.calls.length - 1][0];

beforeEach(() => {
  jest.clearAllMocks();
  clearCache();
  mockAuth = { isLoggedIn: true, isProviderProfile: false, isAdmin: false, currentUser: { id: 7 } };
  mockParams = {};
  mockItems = [
    topicRow(),
    topicRow({ id: 10, title: 'Cat food', isMine: true, unreadReplyCount: 2 }),
  ];
});

afterEach(() => setPlatform('web'));

describeBothLayouts('ForumScreen', ({ renderScreen }) => {
  it('asks for every topic by latest activity, and each card is a link to its topic', async () => {
    renderScreen(<ForumScreen />);

    expect(await screen.findByText('Leash training tips')).toBeTruthy();
    expect(lastQuery()).toMatchObject({ sort: 0, page: 1, perPage: 20 });
    expect(lastQuery().view).toBeUndefined();
    expect(lastQuery().category).toBeUndefined();

    const card = screen
      .getAllByRole('link')
      .find((l) => String(l.props.accessibilityLabel).startsWith('Leash training tips'))!;
    expect(card.props.accessibilityLabel).toContain('Dogs');
    expect(card.props.accessibilityLabel).toContain('2 replies');
    fireEvent.press(card);
    expect(mockNavigate).toHaveBeenCalledWith(
      'ForumTopic',
      expect.objectContaining({ topicId: 9 })
    );
  });

  it('reads the category and My topics from the address, and writes them back', async () => {
    mockParams = { category: 3, view: 'mine' };
    renderScreen(<ForumScreen />);
    await screen.findByText('Cat food');

    expect(lastQuery()).toMatchObject({ view: 1, category: 3 });
    expect(screen.getByText(/doesn't replace a vet/)).toBeTruthy();
    expect(screen.getByText('2 new')).toBeTruthy();

    fireEvent.press(screen.getByRole('button', { name: 'Cats' }));
    expect(mockSetParams).toHaveBeenCalledWith({ category: 1 });
    fireEvent.press(screen.getByRole('radio', { name: 'All topics' }));
    expect(mockSetParams).toHaveBeenCalledWith({ view: undefined });
  });

  it('starts a new topic through the Community action, in the chosen category', async () => {
    mockParams = { category: 6 };
    renderScreen(<ForumScreen />);
    await screen.findByText('Leash training tips');

    fireEvent.press(screen.getAllByLabelText('New topic')[0]);

    expect(mockCommunityAction).toHaveBeenCalledWith(expect.any(Function), {
      resumePath: 'community/forum/new?category=6',
    });
    expect(mockNavigate).toHaveBeenCalledWith('CreateForumTopic', { category: 6 });
  });

  it('offers a guest no My topics and a business login no New topic', async () => {
    mockAuth = { isLoggedIn: false, isProviderProfile: false, isAdmin: false, currentUser: null };
    const { unmount } = renderScreen(<ForumScreen />);
    await screen.findByText('Leash training tips');
    expect(screen.queryByText('My topics')).toBeNull();
    unmount();

    mockAuth = {
      isLoggedIn: true,
      isProviderProfile: true,
      isAdmin: false,
      currentUser: { id: 2 },
    };
    renderScreen(<ForumScreen />);
    await screen.findByText('Leash training tips');
    expect(screen.queryByLabelText('New topic')).toBeNull();
  });

  it('says when there are no topics, and when the search finds none', async () => {
    mockItems = [];
    const { unmount } = renderScreen(<ForumScreen />);
    expect(await screen.findByText('No topics here yet.')).toBeTruthy();
    unmount();

    mockParams = { category: 2 };
    renderScreen(<ForumScreen />);
    await waitFor(() => expect(screen.getByText('No topic matches your search.')).toBeTruthy());
  });
});
