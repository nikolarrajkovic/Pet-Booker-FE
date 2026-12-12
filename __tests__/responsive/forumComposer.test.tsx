import React from 'react';
import { screen } from '@testing-library/react-native';
import { renderDesktop, renderMobile, setPlatform } from '../test-utils';
import { clearCache } from '../../services/cache';

/**
 * B24 (WEB_LAYOUT.md): the forum's reply field is docked in the screen's footer on the phone
 * design, where the keyboard lifts it, and sits in the page under the replies on the web.
 */

jest.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    isLoggedIn: true,
    isProviderProfile: false,
    isAdmin: false,
    currentUser: { id: 7 },
  }),
}));
jest.mock('../../context/LocaleContext', () => {
  const { translate, tEnumLabel } = jest.requireActual('../../i18n');
  const { pluralForm } = jest.requireActual('../../i18n/plural');
  const value = {
    t: (key: string, params?: Record<string, unknown>) => translate('en', key, params),
    tPlural: (n: number, keys: Record<string, string>, params?: Record<string, unknown>) =>
      translate('en', keys[pluralForm('en', n)], { n, count: n, ...params }),
    tEnum: (name: string, v: number, fallback?: string) => tEnumLabel('en', name, v, fallback),
    language: 'en',
  };
  return { useLocale: () => value };
});
jest.mock('../../context/ToastContext', () => ({
  useToast: () => ({ showError: jest.fn(), showSuccess: jest.fn(), showInfo: jest.fn() }),
}));
jest.mock('../../hooks/useCommunityAction', () => ({
  useCommunityAction: () => (action: () => void) => action(),
}));
jest.mock('../../hooks/useBlockUser', () => ({ useBlockUser: () => jest.fn() }));
jest.mock('../../hooks/useCommunityGuidelinesGate', () => ({
  useCommunityGuidelinesGate: () => ({
    ensureAccepted: jest.fn(async () => true),
    reopen: jest.fn(async () => true),
    modal: null,
    mustAccept: false,
  }),
}));
jest.mock('../../components/community/NoticeContactLine', () => {
  const { Text } = require('react-native');
  return { __esModule: true, default: () => <Text>notice-contact-line</Text> };
});
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn(), canGoBack: () => true, goBack: jest.fn() }),
  useRoute: () => ({ name: 'ForumTopic', key: 'k', params: { topicId: 9 } }),
  useFocusEffect: jest.fn(),
}));
jest.mock('../../services/forum', () => {
  const { replyFixture, topicFixture } = jest.requireActual('../forumFixtures');
  return {
    ...jest.requireActual('../../services/forum'),
    getForumTopic: async () => topicFixture(),
    getForumRepliesPage: async () => ({
      items: [replyFixture()],
      totalItems: 1,
      totalPages: 1,
      currentPage: 1,
      itemsPerPage: 20,
      hasNextPage: false,
    }),
  };
});

import ForumTopicScreen from '../../screens/forum-screen/containers/ForumTopicScreen';

const inBar = (node: any): boolean =>
  !!node && (node.props?.testID === 'forum-reply-bar' || inBar(node.parent));
const inScroll = (node: any): boolean =>
  !!node && (node.type === 'RCTScrollView' || inScroll(node.parent));

beforeEach(() => clearCache());
afterEach(() => setPlatform('web'));

it('phone: the reply field is docked in the footer bar, outside the scrolling topic', async () => {
  renderMobile(<ForumTopicScreen />);
  await screen.findByText('Treats and patience, every day.');
  const field = screen.getByLabelText('Write a reply');
  expect(inBar(field)).toBe(true);
  expect(inScroll(field)).toBe(false);
});

it('web: the reply field sits in the page, with no footer', async () => {
  renderDesktop(<ForumTopicScreen />);
  await screen.findByText('Treats and patience, every day.');
  expect(inBar(screen.getByLabelText('Write a reply'))).toBe(false);
  expect(screen.queryByTestId('forum-reply-bar')).toBeNull();
});
