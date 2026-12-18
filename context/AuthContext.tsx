import React, {
  createContext,
  useCallback,
  useState,
  useContext,
  useEffect,
  useMemo,
  useRef,
  ReactNode,
} from 'react';
import { loginWithEmailPassword, getMe, CurrentUser } from '../services/auth';
import { getAccessToken, getRefreshToken, clearTokens } from '../services/token-storage';
import { endSession } from '../services/end-session';
import { SessionEndedError } from '../services/session';
import { clearCache } from '../services/cache';
import { registerSessionExpiredHandler, registerSignedInProbe, statusOf } from '../services/http';
import { beginSession } from '../services/begin-session';
import { resetShownOnce } from '../hooks/useShowOnce';
import { registerDisplayCurrency, DEFAULT_CURRENCY } from '../services/currency';
import { savePreferredLanguage } from '../services/notifications';
import { useLocale } from './LocaleContext';
import { applyPendingProfile } from '../services/pending-profile';

type AuthContextType = {
  isLoggedIn: boolean;
  isLoading: boolean;
  isPartner: boolean;
  isAdmin: boolean;
  isProviderProfile: boolean;
  currentUser: CurrentUser | null;
  signIn: (accessToken: string, refreshToken?: string) => Promise<void>;
  signInWithCredentials: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const { language } = useLocale();

  // Both collections are optional-chained. `groups` always was; `roles` was not, and an
  // `/auth/me` body without it threw here — inside the provider that wraps the whole tree, with no
  // error boundary above it, so the app rendered a blank white page and nothing said why. The
  // type says `string[]`, but that is an assertion about JSON off the wire, not a guarantee.
  const isAdmin =
    (currentUser?.roles?.includes('Admin') || currentUser?.groups?.includes('Admin')) ?? false;
  // The backend marks an approved partner by adding them to the 'ServiceProvider'
  // group (there is no 'Partner' role); keep the role check as a fallback.
  const isPartner =
    (currentUser?.groups?.includes('ServiceProvider') || currentUser?.roles?.includes('Partner')) ??
    false;
  // A managed ProviderProfile login: an account that has no Domain.User behind it at all. That
  // is a different question from isPartner (a pet owner who also runs services is a User who
  // owns a ServiceProvider), and it is the one that decides whether per-user rows — notification
  // settings, pets, push devices — can exist for this session. /auth/me returns 0 here for every
  // account that does have a user row.
  const isProviderProfile = (currentUser?.providerProfileId ?? 0) > 0;

  // The app's language is the person's language: keep the server's copy in step with it, so
  // emails, push notifications and reminders follow it too. Switching language used to change
  // only this device, and every message sent while the app was closed stayed in English.
  // A managed partner profile has no user settings row (its language lives on the profile).
  useEffect(() => {
    const userId = currentUser?.id;
    if (!userId || isProviderProfile) return;
    if (currentUser?.preferredLanguage === language) return;
    let cancelled = false;
    savePreferredLanguage(userId, language)
      .then(() => {
        if (!cancelled) {
          setCurrentUser((u) => (u && u.id === userId ? { ...u, preferredLanguage: language } : u));
        }
      })
      .catch(() => {
        // Best-effort: the app itself is already in the new language; the next start retries.
      });
    return () => {
      cancelled = true;
    };
  }, [currentUser?.id, currentUser?.preferredLanguage, language, isProviderProfile]);

  useEffect(() => {
    const checkAuthStatus = async () => {
      try {
        // A session exists while EITHER token does. An expired access token is renewed with the
        // refresh token by `getMe()` (apiAuthFetch → services/session.ts); this used to look at the
        // access token alone, so every reload or app start more than 30 minutes after the last
        // request showed the login screen with a valid 7-day refresh token in storage
        // (front-end review 2026-10-14, S2).
        const hasSession = (await getAccessToken()) !== null || (await getRefreshToken()) !== null;
        if (hasSession) {
          setIsLoggedIn(true);
          const user = await getMe();
          setCurrentUser(user);
        }
      } catch (error) {
        // Only a rejected session means it is over: the refresh token refused (SessionEndedError,
        // already signed out by the handler below) or `/auth/me` refusing the token. Anything else
        // (429, 5xx, a network blip, the API restarting) says nothing about the session, and
        // signing out on it stranded users who still held perfectly good tokens: the app showed
        // the login screen while `auth_access_token` sat in storage, unexpired. That happened for
        // real whenever the shared auth rate limit was exhausted by someone else on the same IP.
        //
        // Stay signed in on a transient failure and leave `currentUser` null; screens already
        // tolerate that, and `refreshUser()` fills it in on the next successful call.
        const status = statusOf(error);
        const tokenRejected =
          error instanceof SessionEndedError || status === 401 || status === 403;
        if (tokenRejected) {
          await clearTokens();
          setIsLoggedIn(false);
          setCurrentUser(null);
        }
      } finally {
        setIsLoading(false);
      }
    };
    checkAuthStatus();
  }, []);

  // Mirror the user's display-currency preference into services/currency so that pure
  // formatting code can reach it. Only amounts the API doesn't stamp with a currency of
  // their own fall back to this; signing out returns it to the app default.
  useEffect(() => {
    registerDisplayCurrency(currentUser?.preferredCurrency ?? DEFAULT_CURRENCY);
  }, [currentUser?.preferredCurrency]);

  // Register a handler so http.ts can trigger sign-out when a token refresh fails,
  // without creating a circular import between services and context.
  useEffect(() => {
    registerSessionExpiredHandler(async () => {
      await clearTokens();
      clearCache();
      setCurrentUser(null);
      setIsLoggedIn(false);
    });
  }, []);

  // What the UI believes, for apiAuthFetch: a signed-in screen with no tokens left ends the
  // session rather than calling the API as a guest.
  const isLoggedInRef = useRef(isLoggedIn);
  isLoggedInRef.current = isLoggedIn;
  useEffect(() => {
    registerSignedInProbe(() => isLoggedInRef.current);
  }, []);

  const signIn = useCallback(async (accessToken: string, refreshToken?: string) => {
    // Empties the cache the guest filled, then stores the tokens.
    await beginSession(accessToken, refreshToken);
    const user = await getMe();
    setCurrentUser(user);
    setIsLoggedIn(true);
    // The photo given at sign-up waits on the device for the account's first sign-in, when it
    // can be uploaded (services/pending-profile.ts; the address went with the registration). Not
    // awaited: signing in never waits on it, and a failure leaves it for the next sign-in.
    if (user?.id && user.email) {
      applyPendingProfile(user.id, user.email)
        .then(async (saved) => {
          if (saved) setCurrentUser(await getMe());
        })
        .catch(() => {});
    }
  }, []);

  const signInWithCredentials = useCallback(
    async (identifier: string, password: string) => {
      const { accessToken, refreshToken } = await loginWithEmailPassword({ identifier, password });
      await signIn(accessToken, refreshToken ?? undefined);
    },
    [signIn]
  );

  const currentUserId = currentUser?.id;
  const signOut = useCallback(async () => {
    // This device's push row is retired and its session ended on the server (both best effort),
    // then the tokens are forgotten: in that order, because the first two need the session
    // (services/end-session.ts).
    await endSession(currentUserId);
    // The server-state cache outlives any one screen, so it has to be emptied with the session:
    // whoever signs in next on this device must not be handed the previous account's bookings,
    // pets or messages out of it.
    clearCache();
    // Session-scoped "show this once" flags belong to the account that just left — without this
    // the next person to sign in on the same device never sees their own welcome.
    resetShownOnce();
    setCurrentUser(null);
    setIsLoggedIn(false);
  }, [currentUserId]);

  const refreshUser = useCallback(async () => {
    const user = await getMe();
    setCurrentUser(user);
  }, []);

  // One value object per change, not per render: a new object re-renders every reader of the
  // context, and a toast showing and going re-rendered most of the app twice (review 2026-12-16,
  // T21).
  const value = useMemo(
    () => ({
      isLoggedIn,
      isLoading,
      isPartner,
      isAdmin,
      isProviderProfile,
      currentUser,
      signIn,
      signInWithCredentials,
      signOut,
      refreshUser,
    }),
    [
      isLoggedIn,
      isLoading,
      isPartner,
      isAdmin,
      isProviderProfile,
      currentUser,
      signIn,
      signInWithCredentials,
      signOut,
      refreshUser,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};
