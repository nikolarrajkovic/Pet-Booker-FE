import { useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLocale } from '../context/LocaleContext';
import { showAlert } from '../services/alert';
import { useRequireSignIn } from './useRequireSignIn';

export type CommunityActionOptions = {
  /**
   * Link path a guest lands on after signing in, e.g. `'community/adoption/42/request'`, so the
   * form they asked for opens rather than the page they were on. Default: the page the guest is on.
   */
  resumePath?: string;
};

/**
 * Runs a Community write action (list an animal, request an adoption, start a topic):
 * - a guest signs in first and is brought back to `resumePath` (or the page);
 * - a managed business login is told a personal account is needed (it has no user row, so the
 *   API refuses every Community write it could send);
 * - anyone else goes on.
 *
 * The hub uses it, and so does every Community feature, so the three cases are decided once.
 */
export function useCommunityAction() {
  const { isProviderProfile } = useAuth();
  const { t } = useLocale();
  const requireSignIn = useRequireSignIn();

  return useCallback(
    (action: () => void, options?: CommunityActionOptions) => {
      requireSignIn(() => {
        if (isProviderProfile) {
          showAlert(t('community.personalAccountTitle'), t('community.personalAccountBody'));
          return;
        }
        action();
      }, options);
    },
    [isProviderProfile, requireSignIn, t]
  );
}
