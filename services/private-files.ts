import { Platform } from 'react-native';
import { showAlert } from './alert';
import { openDocument } from './open-document';
import { resolveImageUrl } from './service-providers';
import type { TranslationKey } from '../i18n';

type Translate = (key: TranslationKey, params?: Record<string, string | number>) => string;

/**
 * Opens a private file (a health record's PDF or original photo; FE-H3, behaviour B23) through a
 * short-lived signed link the API hands out: `/files/{name}?token=…`, good for five minutes, which
 * a browser tab or the system viewer can open without the session.
 *
 * - **Web:** a tab is opened at once, inside the tap, so popup blockers allow it; once the link
 *   arrives the tab is pointed at it. It is cut from this page (`opener = null`). If the link can't
 *   be had, the tab is closed again.
 * - **Phone:** the link goes to the system browser or viewer (`openDocument`), where the file can
 *   be zoomed, shared or saved.
 *
 * Either way a failed link request says so (`common.fileOpenErrorTitle/Msg`).
 */
export async function openPrivateFile(
  getLink: () => Promise<{ url: string }>,
  t: Translate
): Promise<void> {
  const fail = () => showAlert(t('common.fileOpenErrorTitle'), t('common.fileOpenErrorMsg'));

  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const tab = window.open('about:blank', '_blank');
    let url: string;
    try {
      url = resolveImageUrl((await getLink()).url);
    } catch {
      tab?.close();
      fail();
      return;
    }
    if (tab) {
      tab.opener = null;
      tab.location.href = url;
    } else {
      // The browser refused even the tab opened in the tap: open the link the plain way.
      await openDocument(url, t);
    }
    return;
  }

  let url: string;
  try {
    url = resolveImageUrl((await getLink()).url);
  } catch {
    fail();
    return;
  }
  await openDocument(url, t);
}
