import { useCallback } from 'react';
import { useLocale } from '../context/LocaleContext';
import { useToast } from '../context/ToastContext';
import { showAlert } from '../services/alert';
import { getErrorMessage } from '../services/http';
import { blockUser } from '../services/user-blocks';

/**
 * Blocking a member from a post, a listing or a request (backend `docs/community/forum.md` §6.4):
 * a confirmation saying what a block does, then the block and a toast. Resolves true once
 * blocked, false when cancelled or refused, so the caller can leave the page.
 */
export function useBlockUser() {
  const { t } = useLocale();
  const { showSuccess, showError } = useToast();
  return useCallback(
    (member: { id: number; displayName: string }) =>
      new Promise<boolean>((resolve) => {
        const name = member.displayName.trim() || t('community.member');
        showAlert(t('community.blockTitle', { name }), t('community.blockMessage'), [
          { text: t('community.cancel'), style: 'cancel', onPress: () => resolve(false) },
          {
            text: t('community.blockConfirm'),
            style: 'destructive',
            onPress: async () => {
              try {
                await blockUser(member.id);
                showSuccess(t('community.blocked'));
                resolve(true);
              } catch (e) {
                showError(getErrorMessage(e, t('community.blockFailed')));
                resolve(false);
              }
            },
          },
        ]);
      }),
    [t, showSuccess, showError]
  );
}
