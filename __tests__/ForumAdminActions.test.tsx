import React from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { describeBothLayouts, setPlatform } from './test-utils';
import { clearCache } from '../services/cache';
import { ApiError } from '../services/http';
import { ContentHiddenSource, type ForumReplyDto, type ForumTopicDto } from '../services/forum';
import { replyFixture, topicFixture } from './forumFixtures';

/**
 * A moderator's actions on the topic page (backend docs/forum.md "Reports and moderation", BE-F2;
 * FE-F2): the admin's menu entries by the post's state, the reason prompt (at least 10 characters,
 * what the author is told) for a hide and a removal, a removed topic leaving the screen, an admin's
 * own post keeping Edit and Delete, the server's refusal shown, and nothing of it for a member.
 */

let mockAuth: any = {
  isLoggedIn: true,
  isProviderProfile: false,
  isAdmin: true,
  currentUser: { id: 1 },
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
    showInfo: jest.fn(),
    showToast: jest.fn(),
  }),
}));

jest.mock('../hooks/useCommunityAction', () => ({
  useCommunityAction: () => (action: () => void) => action(),
}));
jest.mock('../hooks/useBlockUser', () => ({ useBlockUser: () => jest.fn(async () => true) }));
jest.mock('../hooks/useCommunityGuidelinesGate', () => ({
  useCommunityGuidelinesGate: () => ({
    ensureAccepted: jest.fn(async () => true),
    reopen: jest.fn(async () => true),
    modal: null,
    mustAccept: false,
  }),
}));
jest.mock('../services/alert', () => ({ showAlert: jest.fn() }));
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

const mockGoBack = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn(), canGoBack: () => true, goBack: mockGoBack }),
  useRoute: () => ({ name: 'ForumTopic', key: 'k', params: { topicId: 9 } }),
  useFocusEffect: jest.fn(),
}));

let mockTopic: () => Promise<ForumTopicDto> = async () => topicFixture();
let mockReplies: ForumReplyDto[] = [replyFixture()];
jest.mock('../services/forum', () => ({
  ...jest.requireActual('../services/forum'),
  getForumTopic: () => mockTopic(),
  getForumRepliesPage: async () => ({
    items: mockReplies,
    totalItems: mockReplies.length,
    totalPages: 1,
    currentPage: 1,
    itemsPerPage: 20,
    hasNextPage: false,
  }),
  markForumTopicRead: jest.fn(async () => undefined),
}));

const mockAdmin = {
  hideForumTopic: jest.fn(async (_id: number, _reason: string) => undefined),
  removeForumTopic: jest.fn(async (_id: number, _reason: string) => undefined),
  unhideForumTopic: jest.fn(async (_id: number) => undefined),
  pinForumTopic: jest.fn(async (_id: number) => undefined),
  unpinForumTopic: jest.fn(async (_id: number) => undefined),
  lockForumTopic: jest.fn(async (_id: number) => undefined),
  unlockForumTopic: jest.fn(async (_id: number) => undefined),
  hideForumReply: jest.fn(async (_id: number, _reason: string) => undefined),
  removeForumReply: jest.fn(async (_id: number, _reason: string) => undefined),
  unhideForumReply: jest.fn(async (_id: number) => undefined),
};
jest.mock('../services/admin', () => ({
  hideForumTopic: (id: number, r: string) => mockAdmin.hideForumTopic(id, r),
  removeForumTopic: (id: number, r: string) => mockAdmin.removeForumTopic(id, r),
  unhideForumTopic: (id: number) => mockAdmin.unhideForumTopic(id),
  pinForumTopic: (id: number) => mockAdmin.pinForumTopic(id),
  unpinForumTopic: (id: number) => mockAdmin.unpinForumTopic(id),
  lockForumTopic: (id: number) => mockAdmin.lockForumTopic(id),
  unlockForumTopic: (id: number) => mockAdmin.unlockForumTopic(id),
  hideForumReply: (id: number, r: string) => mockAdmin.hideForumReply(id, r),
  removeForumReply: (id: number, r: string) => mockAdmin.removeForumReply(id, r),
  unhideForumReply: (id: number) => mockAdmin.unhideForumReply(id),
}));

import ForumTopicScreen from '../screens/forum-screen/containers/ForumTopicScreen';

const ADMIN = { isLoggedIn: true, isProviderProfile: false, isAdmin: true, currentUser: { id: 1 } };

beforeEach(() => {
  jest.clearAllMocks();
  clearCache();
  mockAuth = ADMIN;
  mockTopic = async () => topicFixture();
  mockReplies = [replyFixture()];
});

afterEach(() => setPlatform('web'));

const openMenu = (index = 0) => fireEvent.press(screen.getAllByLabelText('More actions')[index]);
const loaded = () => screen.findByText(/walk calmly on the leash/);

/** Opens the prompt behind a menu entry, types the reason and confirms with `confirm`. */
async function giveReason(entry: string, title: string, reason: string, confirm: string, menu = 0) {
  openMenu(menu);
  fireEvent.press(screen.getByText(entry));
  fireEvent.changeText(screen.getByLabelText(title), reason);
  await act(async () => {
    fireEvent.press(screen.getByText(confirm));
  });
}

describeBothLayouts('ForumTopicScreen: a moderator', ({ renderScreen }) => {
  it("offers Hide, Pin, Lock and Remove on a member's topic, and no Report or Block", async () => {
    renderScreen(<ForumTopicScreen />);
    await loaded();

    openMenu();
    for (const entry of ['Hide', 'Pin to the top', 'Lock replies', 'Remove']) {
      expect(screen.getByText(entry)).toBeTruthy();
    }
    expect(screen.queryByText('Report topic')).toBeNull();
    expect(screen.queryByText('Block Ana P.')).toBeNull();
    expect(screen.queryByText('Edit')).toBeNull();
  });

  it('hides a topic only with a reason of 10 characters, and says the author was told', async () => {
    renderScreen(<ForumTopicScreen />);
    await loaded();

    openMenu();
    fireEvent.press(screen.getByText('Hide'));
    fireEvent.changeText(screen.getByLabelText('Hide this topic'), 'Spam');
    expect(screen.getByText('Give a reason of at least 10 characters.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Hide' }).props.accessibilityState).toEqual(
      expect.objectContaining({ disabled: true })
    );

    fireEvent.changeText(
      screen.getByLabelText('Hide this topic'),
      '  Selling puppies is not allowed.  '
    );
    await act(async () => {
      fireEvent.press(screen.getByText('Hide'));
    });
    expect(mockAdmin.hideForumTopic).toHaveBeenCalledWith(9, 'Selling puppies is not allowed.');
    expect(mockShowSuccess).toHaveBeenCalledWith('Hidden. The author has been told.');
  });

  it('offers Show again, Unpin and Unlock on a hidden, pinned, locked topic, with no reason asked', async () => {
    mockTopic = async () =>
      topicFixture({
        isHidden: true,
        hiddenSource: ContentHiddenSource.Moderator,
        hiddenReason: 'Advertising',
        isPinned: true,
        isLocked: true,
        canReply: true,
      });
    renderScreen(<ForumTopicScreen />);
    await loaded();
    expect(screen.getByText('Pinned to the top of the forum.')).toBeTruthy();

    openMenu();
    expect(screen.getByText('Unpin')).toBeTruthy();
    expect(screen.getByText('Unlock replies')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByText('Show again'));
    });
    expect(mockAdmin.unhideForumTopic).toHaveBeenCalledWith(9);
    expect(mockShowSuccess).toHaveBeenCalledWith('Visible again.');

    openMenu();
    await act(async () => {
      fireEvent.press(screen.getByText('Unpin'));
    });
    expect(mockAdmin.unpinForumTopic).toHaveBeenCalledWith(9);
  });

  it('pins and locks with one tap each', async () => {
    renderScreen(<ForumTopicScreen />);
    await loaded();

    openMenu();
    await act(async () => {
      fireEvent.press(screen.getByText('Pin to the top'));
    });
    openMenu();
    await act(async () => {
      fireEvent.press(screen.getByText('Lock replies'));
    });
    expect(mockAdmin.pinForumTopic).toHaveBeenCalledWith(9);
    expect(mockAdmin.lockForumTopic).toHaveBeenCalledWith(9);
    expect(mockShowSuccess).toHaveBeenCalledWith('Replies are closed.');
  });

  it('removes a topic with a reason, then leaves it', async () => {
    renderScreen(<ForumTopicScreen />);
    await loaded();

    await giveReason('Remove', 'Remove this topic', 'Breaks the community rules.', 'Remove');
    expect(mockAdmin.removeForumTopic).toHaveBeenCalledWith(9, 'Breaks the community rules.');
    await waitFor(() => expect(mockGoBack).toHaveBeenCalled());
  });

  it("hides and removes a member's reply, and shows a hidden one again", async () => {
    mockReplies = [
      replyFixture(),
      replyFixture({
        id: 32,
        body: 'Puppies for sale, write to me.',
        isHidden: true,
        hiddenSource: ContentHiddenSource.ContentFilter,
      }),
    ];
    renderScreen(<ForumTopicScreen />);
    await loaded();
    await screen.findByText('Puppies for sale, write to me.');

    await giveReason('Hide', 'Hide this reply', 'Shares a phone number.', 'Hide', 1);
    expect(mockAdmin.hideForumReply).toHaveBeenCalledWith(31, 'Shares a phone number.');

    await giveReason('Remove', 'Remove this reply', 'Insults another member.', 'Remove', 1);
    expect(mockAdmin.removeForumReply).toHaveBeenCalledWith(31, 'Insults another member.');
    expect(mockGoBack).not.toHaveBeenCalled();

    openMenu(2);
    await act(async () => {
      fireEvent.press(screen.getByText('Show again'));
    });
    expect(mockAdmin.unhideForumReply).toHaveBeenCalledWith(32);
  });

  it('keeps Edit and Delete on its own topic, adds Pin and Lock, and offers no Hide or Remove', async () => {
    mockTopic = async () => topicFixture({ isMine: true, canEdit: true });
    renderScreen(<ForumTopicScreen />);
    await loaded();

    openMenu();
    for (const entry of ['Edit', 'Delete', 'Pin to the top', 'Lock replies']) {
      expect(screen.getByText(entry)).toBeTruthy();
    }
    expect(screen.queryByText('Hide')).toBeNull();
    expect(screen.queryByText('Remove')).toBeNull();
  });

  it("shows the server's refusal", async () => {
    mockAdmin.pinForumTopic.mockRejectedValueOnce(
      new ApiError('This topic no longer exists.', 404)
    );
    renderScreen(<ForumTopicScreen />);
    await loaded();

    openMenu();
    await act(async () => {
      fireEvent.press(screen.getByText('Pin to the top'));
    });
    expect(mockShowError).toHaveBeenCalledWith('This topic no longer exists.');
    expect(mockShowSuccess).not.toHaveBeenCalled();
  });

  it('gives a member none of it', async () => {
    mockAuth = { ...ADMIN, isAdmin: false, currentUser: { id: 7 } };
    renderScreen(<ForumTopicScreen />);
    await loaded();
    expect(screen.queryByText('Pinned to the top of the forum.')).toBeNull();

    openMenu();
    expect(screen.getByText('Report topic')).toBeTruthy();
    expect(screen.queryByText('Pin to the top')).toBeNull();
    expect(screen.queryByText('Hide')).toBeNull();
  });
});
