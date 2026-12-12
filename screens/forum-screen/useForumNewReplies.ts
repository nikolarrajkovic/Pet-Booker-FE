import { useAuth } from '../../context/AuthContext';
import { useResource } from '../../hooks/useResource';
import { countMyTopicsWithNewReplies } from '../../services/forum';

/**
 * How many of the signed-in member's topics have replies they haven't seen (the Community hub's
 * forum card, forum.md §6.1). Fail-soft: null until loaded and if it fails, so the line simply
 * doesn't show. Business logins post nothing and get nothing.
 */
export function useForumNewReplies(enabled = true): number | null {
  const { isLoggedIn, isProviderProfile, currentUser } = useAuth();
  const userId = currentUser?.id ?? 0;
  const { data } = useResource(
    ['forum-topics', 'new-replies', userId],
    countMyTopicsWithNewReplies,
    {
      enabled: enabled && isLoggedIn && !isProviderProfile && userId > 0,
    }
  );
  return data ?? null;
}
