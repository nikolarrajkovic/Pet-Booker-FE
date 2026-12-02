import { renderHook, act } from '@testing-library/react-native';
import {
  isGuestPath,
  rememberDeepLink,
  takePendingDeepLink,
  toLinkPath,
} from '../navigation/pendingDeepLink';

/**
 * Which links a guest opens directly and which are held until they sign in, and that a Community
 * action brings a guest back to the form they asked for (backend docs/community/foundations.md §6.6).
 */

let mockAuth = { isLoggedIn: false, isProviderProfile: false };
jest.mock('../context/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('../context/LocaleContext', () => ({ useLocale: () => ({ t: (key: string) => key }) }));

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate }),
}));

const mockAlert = jest.fn();
jest.mock('../services/alert', () => ({ showAlert: (...a: unknown[]) => mockAlert(...a) }));

import { useCommunityAction } from '../hooks/useCommunityAction';

beforeEach(() => {
  jest.clearAllMocks();
  takePendingDeepLink();
  mockAuth = { isLoggedIn: false, isProviderProfile: false };
});

describe('isGuestPath', () => {
  it.each([
    'search',
    'profile',
    'services/12',
    'providers/3',
    'legal/terms',
    'legal/privacy',
    'community',
    'community/adoption',
    'community/adoption/agreement',
    'community/adoption/42',
    'community/forum',
    'community/forum/7',
    'community?lang=sr',
    'community/adoption/agreement?lang=ru',
    'community/forum/',
  ])('opens %s for a guest', (path) => {
    expect(isGuestPath(path)).toBe(true);
  });

  it.each([
    'community/adoption/new',
    'community/adoption/mine',
    'community/adoption/42/request',
    'community/adoption/requests/5',
    'community/health',
    'community/forum/new',
    'pets/3/health',
    'admin/reports',
    'bookings/9',
  ])('holds %s until sign-in', (path) => {
    expect(isGuestPath(path)).toBe(false);
  });

  it('keeps a cold /legal/terms link out of the held links', () => {
    // A guest opening /legal/terms used to be held and bounced to the sign-in page.
    expect(toLinkPath('https://app.example/legal/terms')).toBe('legal/terms');
    expect(isGuestPath('legal/terms')).toBe(true);
  });
});

describe('useCommunityAction', () => {
  it('runs the action for a member', () => {
    mockAuth = { isLoggedIn: true, isProviderProfile: false };
    const action = jest.fn();
    const { result } = renderHook(() => useCommunityAction());

    act(() => result.current(action, { resumePath: 'community/adoption/new' }));

    expect(action).toHaveBeenCalled();
    expect(takePendingDeepLink()).toBeNull();
  });

  it('sends a guest to sign in and remembers where to resume', () => {
    const action = jest.fn();
    const { result } = renderHook(() => useCommunityAction());

    act(() => result.current(action, { resumePath: 'community/adoption/new' }));

    expect(action).not.toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledWith('Login', expect.anything());
    expect(takePendingDeepLink()).toBe('community/adoption/new');
  });

  it('tells a business login a personal account is needed', () => {
    mockAuth = { isLoggedIn: true, isProviderProfile: true };
    const action = jest.fn();
    const { result } = renderHook(() => useCommunityAction());

    act(() => result.current(action));

    expect(action).not.toHaveBeenCalled();
    expect(mockAlert).toHaveBeenCalledWith(
      'community.personalAccountTitle',
      'community.personalAccountBody'
    );
  });

  it('remembers the page when no resume path is given', () => {
    rememberDeepLink(null);
    const { result } = renderHook(() => useCommunityAction());

    act(() => result.current(jest.fn()));

    expect(mockNavigate).toHaveBeenCalledWith('Login', expect.anything());
  });
});
