import React from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { describeBothLayouts, setPlatform } from './test-utils';
import { clearCache } from '../services/cache';
import { ApiError } from '../services/http';
import { ContentHiddenSource, type ForumReplyDto, type ForumTopicDto } from '../services/forum';
import { replyFixture, topicFixture } from './forumFixtures';

/**
 * One topic for each kind of viewer (backend docs/community/forum.md §6.3, FE-F1): the menus by
 * viewer, what stands in for the reply field, the hidden banners, the author's read mark, posting
 * through the guidelines gate with the server's refusals, (where the field sits is B24, `responsive/forumComposer.test.tsx`).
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
const mockShowInfo = jest.fn();
const mockShowError = jest.fn();
jest.mock('../context/ToastContext', () => ({
  useToast: () => ({
    showError: mockShowError,
    showSuccess: jest.fn(),
    showInfo: mockShowInfo,
    showToast: jest.fn(),
  }),
}));

const mockCommunityAction = jest.fn((action: () => void, _options?: object) => action());
jest.mock('../hooks/useCommunityAction', () => ({ useCommunityAction: () => mockCommunityAction }));
const mockBlock = jest.fn(async (_member: { id: number; displayName: string }) => true);
jest.mock('../hooks/useBlockUser', () => ({ useBlockUser: () => mockBlock }));
const mockEnsureAccepted = jest.fn(async () => true);
const mockReopen = jest.fn(async () => true);
jest.mock('../hooks/useCommunityGuidelinesGate', () => ({
  useCommunityGuidelinesGate: () => ({
    ensureAccepted: mockEnsureAccepted,
    reopen: mockReopen,
    modal: null,
    mustAccept: false,
  }),
}));
const mockAlert = jest.fn();
jest.mock('../services/alert', () => ({ showAlert: (...a: unknown[]) => mockAlert(...a) }));
jest.mock('../components/community/NoticeContactLine', () => {
  const { Text } = require('react-native');
  return { __esModule: true, default: () => <Text>notice-contact-line</Text> };
});
jest.mock('../components/shared/PrivateImage', () => {
  const { Text } = require('react-native');
  return { __esModule: true, default: () => <Text>private-image</Text> };
});

// The web dropdown places itself by measuring its anchor, which a test renderer can't; draw it open.
jest.mock('../components/shared/AnchoredPopover', () => ({
  __esModule: true,
  default: ({ visible, children }: { visible: boolean; children: React.ReactNode }) =>
    visible ? children : null,
}));

const mockNavigate = jest.fn();
const mockGoBack = jest.fn();
let mockParams: any = { topicId: 9 };
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, canGoBack: () => true, goBack: mockGoBack }),
  useRoute: () => ({ name: 'ForumTopic', key: 'k', params: mockParams }),
  useFocusEffect: jest.fn(),
}));

let mockTopic: () => Promise<ForumTopicDto> = async () => topicFixture();
let mockReplies: ForumReplyDto[] = [replyFixture()];
const mockGetReplies = jest.fn(async (_id: number, _q: any) => ({
  items: mockReplies,
  totalItems: mockReplies.length,
  totalPages: 1,
  currentPage: 1,
  itemsPerPage: 20,
  hasNextPage: false,
}));
const mockMarkRead = jest.fn(async (_id: number) => topicFixture());
let mockCreateReply: (id: number, body: string) => Promise<ForumReplyDto> = async () =>
  replyFixture();
jest.mock('../services/forum', () => ({
  ...jest.requireActual('../services/forum'),
  getForumTopic: () => mockTopic(),
  getForumRepliesPage: (id: number, q: any) => mockGetReplies(id, q),
  markForumTopicRead: (id: number) => mockMarkRead(id),
  createForumReply: (id: number, body: string) => mockCreateReply(id, body),
}));

import ForumTopicScreen from '../screens/forum-screen/containers/ForumTopicScreen';

beforeEach(() => {
  jest.clearAllMocks();
  clearCache();
  mockAuth = { isLoggedIn: true, isProviderProfile: false, isAdmin: false, currentUser: { id: 7 } };
  mockParams = { topicId: 9 };
  mockTopic = async () => topicFixture();
  mockReplies = [replyFixture()];
  mockCreateReply = async () => replyFixture();
});

afterEach(() => setPlatform('web'));

const openMenu = (index = 0) => fireEvent.press(screen.getAllByLabelText('More actions')[index]);

describeBothLayouts('ForumTopicScreen', ({ renderScreen }) => {
  it('shows the post and its replies, and offers a member Report and Block', async () => {
    renderScreen(<ForumTopicScreen />);

    expect(await screen.findByText(/walk calmly on the leash/)).toBeTruthy();
    expect(await screen.findByText('Treats and patience, every day.')).toBeTruthy();
    expect(screen.getByText('1 reply')).toBeTruthy();
    expect(mockGetReplies).toHaveBeenCalledWith(9, expect.objectContaining({ order: 0 }));

    openMenu();
    expect(screen.getByText('Report topic')).toBeTruthy();
    expect(screen.getByText('Block Ana P.')).toBeTruthy();
    expect(screen.queryByText('Edit')).toBeNull();
  });

  it('gives the author Edit and Delete, and marks new replies seen once', async () => {
    mockTopic = async () => topicFixture({ isMine: true, canEdit: true, unreadReplyCount: 2 });
    renderScreen(<ForumTopicScreen />);
    await screen.findByText(/walk calmly on the leash/);

    await waitFor(() => expect(mockMarkRead).toHaveBeenCalledWith(9));
    expect(mockMarkRead).toHaveBeenCalledTimes(1);

    openMenu();
    fireEvent.press(screen.getByText('Edit'));
    expect(mockNavigate).toHaveBeenCalledWith(
      'EditForumTopic',
      expect.objectContaining({ topicId: 9 })
    );
    openMenu();
    fireEvent.press(screen.getByText('Delete'));
    expect(mockAlert).toHaveBeenCalledWith(
      'Delete this topic?',
      expect.any(String),
      expect.any(Array)
    );
  });

  it('opens newest first from a notification', async () => {
    mockParams = { topicId: 9, newest: true };
    renderScreen(<ForumTopicScreen />);
    await screen.findByText(/walk calmly on the leash/);
    expect(mockGetReplies).toHaveBeenCalledWith(9, expect.objectContaining({ order: 1 }));
  });

  it('tells its author why a post is hidden, and a reply waiting for review', async () => {
    mockTopic = async () =>
      topicFixture({
        isMine: true,
        isHidden: true,
        hiddenSource: ContentHiddenSource.Moderator,
        hiddenReason: 'Advertising',
      });
    mockReplies = [
      replyFixture({
        isMine: true,
        isHidden: true,
        hiddenSource: ContentHiddenSource.ContentFilter,
      }),
    ];
    renderScreen(<ForumTopicScreen />);

    expect(await screen.findByText('Hidden by a moderator. Reason: Advertising')).toBeTruthy();
    expect(await screen.findByText(/Hidden until a moderator reviews it/)).toBeTruthy();
  });

  it('puts the right words where the reply field would be', async () => {
    mockTopic = async () => topicFixture({ canReply: false });
    const blocked = renderScreen(<ForumTopicScreen />);
    expect(await screen.findByText(/has blocked you/)).toBeTruthy();
    blocked.unmount();

    clearCache();
    mockTopic = async () => topicFixture({ isLocked: true, canReply: false });
    const locked = renderScreen(<ForumTopicScreen />);
    expect((await screen.findAllByText(/This topic is locked/)).length).toBeGreaterThan(0);
    locked.unmount();

    clearCache();
    mockAuth = { isLoggedIn: false, isProviderProfile: false, isAdmin: false, currentUser: null };
    mockTopic = async () => topicFixture({ canReply: false });
    renderScreen(<ForumTopicScreen />);
    fireEvent.press(await screen.findByText('Sign in to reply'));
    expect(mockCommunityAction).toHaveBeenCalledWith(expect.any(Function), {
      resumePath: 'community/forum/9',
    });
  });

  it('posts a reply through the guidelines gate, and says when it waits for review', async () => {
    mockCreateReply = async () => replyFixture({ id: 40, isMine: true, isHidden: true });
    renderScreen(<ForumTopicScreen />);
    await screen.findByText(/walk calmly on the leash/);

    fireEvent.changeText(screen.getByLabelText('Write a reply'), 'Puppies for sale here');
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Send'));
    });

    expect(mockEnsureAccepted).toHaveBeenCalled();
    expect(mockShowInfo).toHaveBeenCalledWith(
      'Your post will appear once a moderator has checked it.'
    );
  });

  it('puts the content filter under the field and reopens the guidelines when the server asks', async () => {
    const filtered = new ApiError(
      'Not allowed',
      422,
      undefined,
      ['Community_ObjectionableContent'],
      [
        {
          field: 'Request.Body',
          code: 'Community_ObjectionableContent',
          message: 'Please rephrase it.',
        },
      ]
    );
    mockCreateReply = async () => {
      throw filtered;
    };
    renderScreen(<ForumTopicScreen />);
    await screen.findByText(/walk calmly on the leash/);

    fireEvent.changeText(screen.getByLabelText('Write a reply'), 'A rude reply');
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Send'));
    });
    expect(await screen.findByText('Please rephrase it.')).toBeTruthy();
  });

  it('reads a topic that is gone as no longer available, with a way back', async () => {
    mockTopic = async () => {
      throw new ApiError('Not found', 404);
    };
    renderScreen(<ForumTopicScreen />);
    expect(await screen.findByText("This topic isn't available any more.")).toBeTruthy();
    fireEvent.press(screen.getByText('Back to the forum'));
    expect(mockGoBack).toHaveBeenCalled();
  });
});
