import React, { useCallback, useRef, useState } from 'react';
import CommunityGuidelinesModal from '../components/community/CommunityGuidelinesModal';
import { useAuth } from '../context/AuthContext';
import { useLocale } from '../context/LocaleContext';
import { useToast } from '../context/ToastContext';
import { showAlert } from '../services/alert';
import {
  COMMUNITY_GUIDELINES_VERSION,
  acceptCommunityGuidelines,
  getCommunityGuidelinesStatus,
  type CommunityGuidelinesStatus,
} from '../services/community-guidelines';
import { ApiError, getErrorMessage } from '../services/http';
import { useResource } from './useResource';

/** Members already shown this build's new version this session (one prompt per session). */
const shownNewVersion = new Set<number>();
/** For tests. */
export const resetGuidelinesSession = () => shownNewVersion.clear();

type Prompt = { kind: 'required' | 'updated'; resolve: (ok: boolean) => void };

/**
 * Runs before a member's first Community post (backend `docs/community/forum.md` §4.7, §6.4).
 * `ensureAccepted()` resolves:
 * - for a member who never accepted any version: after the modal, true once they accept, false if
 *   they close it;
 * - for one who accepted an earlier version while this build carries the server's current one:
 *   true, after showing the new text once per session (accepting records it; closing doesn't stop
 *   the post);
 * - otherwise true at once: a build older than the server shows nothing new and blocks nothing.
 * Guests and business logins pass (they can't post; the screens stop them earlier).
 */
export function useCommunityGuidelinesGate() {
  const { currentUser, isProviderProfile } = useAuth();
  const { t } = useLocale();
  const { showError } = useToast();
  const userId = currentUser?.id ?? 0;
  const enabled = userId > 0 && !isProviderProfile;
  const status = useResource(['community-guidelines', userId], getCommunityGuidelinesStatus, {
    enabled,
  });
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [accepting, setAccepting] = useState(false);
  const promptRef = useRef<Prompt | null>(null);
  promptRef.current = prompt;

  const ensureAccepted = useCallback(async (): Promise<boolean> => {
    if (!enabled) return true;
    let s: CommunityGuidelinesStatus | undefined = status.data;
    if (!s) {
      try {
        s = await getCommunityGuidelinesStatus();
      } catch {
        // The server decides at the post: a failed status read must not block it here.
        return true;
      }
    }
    if (s.mustAccept) {
      return new Promise<boolean>((resolve) => setPrompt({ kind: 'required', resolve }));
    }
    const newerHere =
      s.acceptedVersion !== COMMUNITY_GUIDELINES_VERSION &&
      s.currentVersion === COMMUNITY_GUIDELINES_VERSION;
    if (newerHere && !shownNewVersion.has(userId)) {
      shownNewVersion.add(userId);
      return new Promise<boolean>((resolve) => setPrompt({ kind: 'updated', resolve }));
    }
    return true;
  }, [enabled, status.data, userId]);

  // The server refused a post for want of an acceptance (`Community_GuidelinesNotAccepted`): ask
  // again, whatever the cached status says.
  const reopen = useCallback(
    () =>
      enabled
        ? new Promise<boolean>((resolve) => setPrompt({ kind: 'required', resolve }))
        : Promise.resolve(true),
    [enabled]
  );

  const close = () => {
    const p = promptRef.current;
    setPrompt(null);
    p?.resolve(p.kind === 'updated');
  };

  const accept = async () => {
    const p = promptRef.current;
    if (!p || accepting) return;
    setAccepting(true);
    try {
      const next = await acceptCommunityGuidelines();
      status.setData(next);
      setPrompt(null);
      p.resolve(true);
    } catch (e) {
      if (e instanceof ApiError && e.hasCode('Community_GuidelinesOutdated')) {
        setPrompt(null);
        showAlert(t('community.guidelinesOutdatedTitle'), t('community.guidelinesOutdated'));
        p.resolve(p.kind === 'updated');
      } else {
        showError(getErrorMessage(e, t('community.guidelinesFailed')));
      }
    } finally {
      setAccepting(false);
    }
  };

  const modal = (
    <CommunityGuidelinesModal
      visible={prompt !== null}
      onClose={close}
      onAccept={accept}
      accepting={accepting}
      notice={prompt?.kind === 'updated' ? t('community.guidelinesUpdated') : undefined}
    />
  );

  return { ensureAccepted, reopen, modal, mustAccept: !!status.data?.mustAccept };
}
