import React from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { describeBothLayouts, setPlatform } from './test-utils';
import { clearCache } from '../services/cache';
import { ApiError } from '../services/http';
import { ForumCategory, type ForumTopicDto } from '../services/forum';
import { topicFixture } from './forumFixtures';

/**
 * The topic form (backend docs/community/forum.md §6.3, FE-F1): a new topic in the chosen
 * category, the field rules, the adoption hint, the guidelines gate, a held post, the content
 * filter under its field, an edit that sends only what changed, and who may not edit.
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
const mockShowSuccess = jest.fn();
jest.mock('../context/ToastContext', () => ({
  useToast: () => ({
    showError: mockShowError,
    showSuccess: mockShowSuccess,
    showInfo: mockShowInfo,
    showToast: jest.fn(),
  }),
}));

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

const mockNavigate = jest.fn();
const mockReplace = jest.fn();
const mockGoBack = jest.fn();
let mockRoute: { name: string; params: Record<string, unknown> } = {
  name: 'CreateForumTopic',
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
  }),
  useRoute: () => ({ key: 'k', ...mockRoute }),
  useFocusEffect: jest.fn(),
}));

let mockStored: ForumTopicDto = topicFixture({ isMine: true, canEdit: true });
let mockCreate: jest.Mock<Promise<ForumTopicDto>, [any]> = jest.fn(async (draft: any) =>
  topicFixture({ id: 40, isMine: true, ...draft })
);
const mockUpdate = jest.fn(async (id: number, draft: any) => ({ ...mockStored, id, ...draft }));
jest.mock('../services/forum', () => ({
  ...jest.requireActual('../services/forum'),
  getForumTopic: async () => mockStored,
  createForumTopic: (draft: any) => mockCreate(draft),
  updateForumTopic: (id: number, draft: any) => mockUpdate(id, draft),
}));
jest.mock('../components/shared/PrivateImage', () => {
  const { Text } = require('react-native');
  return { __esModule: true, default: () => <Text>private-image</Text> };
});

import ForumTopicFormScreen from '../screens/forum-screen/containers/ForumTopicFormScreen';

beforeEach(() => {
  jest.clearAllMocks();
  clearCache();
  mockAuth = { isLoggedIn: true, isProviderProfile: false, isAdmin: false, currentUser: { id: 7 } };
  mockRoute = { name: 'CreateForumTopic', params: {} };
  mockStored = topicFixture({ isMine: true, canEdit: true });
  mockGuidelinesOk = true;
  mockCreate = jest.fn(async (draft: any) => topicFixture({ id: 40, isMine: true, ...draft }));
});

afterEach(() => setPlatform('web'));

const fill = (title: string, body: string) => {
  fireEvent.changeText(screen.getByLabelText('Title'), title);
  fireEvent.changeText(screen.getByLabelText('Text'), body);
};
const submit = async (label = 'Post topic') => {
  await act(async () => {
    fireEvent.press(screen.getByText(label));
  });
};

describeBothLayouts('ForumTopicFormScreen', ({ renderScreen }) => {
  it('posts a topic in the chosen category through the guidelines gate, and opens it', async () => {
    mockRoute = { name: 'CreateForumTopic', params: { category: ForumCategory.Training } };
    renderScreen(<ForumTopicFormScreen />);

    expect(screen.getByRole('radio', { name: 'Training', checked: true })).toBeTruthy();
    fill('  Leash pulling  ', 'My dog pulls on every walk. What helped yours?');
    await submit();

    expect(mockEnsureAccepted).toHaveBeenCalled();
    expect(mockCreate).toHaveBeenCalledWith({
      category: ForumCategory.Training,
      title: 'Leash pulling',
      body: 'My dog pulls on every walk. What helped yours?',
      photos: [],
      photosChanged: false,
    });
    expect(mockShowSuccess).toHaveBeenCalledWith('Your topic is posted');
    expect(mockReplace).toHaveBeenCalledWith('ForumTopic', { topicId: 40 });
  });

  it('names what is missing and sends nothing', async () => {
    renderScreen(<ForumTopicFormScreen />);
    fill('Hi', 'short');
    await submit();

    expect(screen.getAllByText('Choose a category.').length).toBeGreaterThan(0);
    expect(
      screen.getAllByText('The title must be between 5 and 150 characters.').length
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText('The text must be between 10 and 10,000 characters.').length
    ).toBeGreaterThan(0);
    expect(mockEnsureAccepted).not.toHaveBeenCalled();
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('sends nothing until the guidelines are accepted', async () => {
    mockGuidelinesOk = false;
    mockRoute = { name: 'CreateForumTopic', params: { category: ForumCategory.Cats } };
    renderScreen(<ForumTopicFormScreen />);
    fill('Scratching post', 'What helped your cat stop scratching the sofa?');
    await submit();
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('points to Adoption under the animal categories only', () => {
    mockRoute = { name: 'CreateForumTopic', params: { category: ForumCategory.Dogs } };
    const { unmount } = renderScreen(<ForumTopicFormScreen />);
    fireEvent.press(screen.getByText('List an animal'));
    expect(mockNavigate.mock.calls[0][0]).toBe('CreateAdoptionListing');
    unmount();

    mockRoute = { name: 'CreateForumTopic', params: { category: ForumCategory.Health } };
    renderScreen(<ForumTopicFormScreen />);
    expect(screen.queryByText('List an animal')).toBeNull();
  });

  it('says a held topic waits for a moderator', async () => {
    mockCreate = jest.fn(async (draft: any) => topicFixture({ id: 41, isHidden: true, ...draft }));
    mockRoute = { name: 'CreateForumTopic', params: { category: ForumCategory.Dogs } };
    renderScreen(<ForumTopicFormScreen />);
    fill('Puppies for sale', 'Three puppies looking for a new home, cheap.');
    await submit();
    expect(mockShowInfo).toHaveBeenCalledWith(
      'Your post will appear once a moderator has checked it.'
    );
    expect(mockReplace).toHaveBeenCalledWith('ForumTopic', { topicId: 41 });
  });

  it('puts the content filter under its field and reopens the guidelines when asked', async () => {
    mockCreate = jest.fn(async (_draft: any) => {
      throw new ApiError(
        'Validation failed.',
        422,
        undefined,
        ['Community_ObjectionableContent'],
        [
          {
            field: 'Request.Title',
            code: 'Community_ObjectionableContent',
            message: 'Please rephrase the title.',
          },
        ]
      );
    });
    mockRoute = { name: 'CreateForumTopic', params: { category: ForumCategory.Dogs } };
    const { unmount } = renderScreen(<ForumTopicFormScreen />);
    fill('A rude title', 'Some text that is long enough.');
    await submit();
    expect((await screen.findAllByText('Please rephrase the title.')).length).toBeGreaterThan(0);
    expect(mockReopen).not.toHaveBeenCalled();
    unmount();

    mockCreate = jest.fn(async (_draft: any) => {
      throw new ApiError(
        'Validation failed.',
        422,
        undefined,
        ['Community_GuidelinesNotAccepted'],
        [{ field: '', code: 'Community_GuidelinesNotAccepted', message: 'Accept the guidelines.' }]
      );
    });
    renderScreen(<ForumTopicFormScreen />);
    fill('Leash pulling', 'My dog pulls on every walk. What helped?');
    await submit();
    await waitFor(() => expect(mockReopen).toHaveBeenCalled());
  });

  it('edits from the stored topic, unchanged until something changes, and goes back to it', async () => {
    mockRoute = { name: 'EditForumTopic', params: { topicId: 9 } };
    renderScreen(<ForumTopicFormScreen />);

    const title = await screen.findByDisplayValue('Leash training tips');
    expect(
      screen.getByRole('button', { name: 'Save changes' }).props.accessibilityState
    ).toMatchObject({
      disabled: true,
    });
    fireEvent.changeText(title, 'Leash training, week two');
    await submit('Save changes');

    expect(mockUpdate).toHaveBeenCalledWith(
      9,
      expect.objectContaining({ title: 'Leash training, week two', photosChanged: false })
    );
    expect(mockShowSuccess).toHaveBeenCalledWith('Changes saved');
    expect(mockGoBack).toHaveBeenCalled();
  });

  it('tells a business login, a stranger and a held topic why there is no form', async () => {
    mockAuth = {
      isLoggedIn: true,
      isProviderProfile: true,
      isAdmin: false,
      currentUser: { id: 2 },
    };
    const business = renderScreen(<ForumTopicFormScreen />);
    expect(screen.getByText('Posting in the forum needs a personal account.')).toBeTruthy();
    business.unmount();

    mockAuth = {
      isLoggedIn: true,
      isProviderProfile: false,
      isAdmin: false,
      currentUser: { id: 7 },
    };
    mockRoute = { name: 'EditForumTopic', params: { topicId: 9 } };
    mockStored = topicFixture({ isMine: false });
    const stranger = renderScreen(<ForumTopicFormScreen />);
    expect(await screen.findByText('Only the author can edit this topic.')).toBeTruthy();
    stranger.unmount();

    clearCache();
    mockStored = topicFixture({ isMine: true, canEdit: false });
    renderScreen(<ForumTopicFormScreen />);
    expect(await screen.findByText("This topic can't be edited now.")).toBeTruthy();
  });
});
