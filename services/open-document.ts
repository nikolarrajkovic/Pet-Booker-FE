import { Linking } from 'react-native';
import { showAlert } from './alert';
import { formatNumber } from '../i18n/numbers';
import type { TranslationKey } from '../i18n';

type Translate = (key: TranslationKey, params?: Record<string, string | number>) => string;

/**
 * Opens a document (a PDF, a DOCX) in the browser or the system viewer. A failure says so in an
 * alert and resolves false. Shared by the admin screens (partner documents), the adoption
 * agreement and, later, health record attachments: there is one opener and no local copies.
 */
export async function openDocument(url: string, t: Translate): Promise<boolean> {
  try {
    await Linking.openURL(url);
    return true;
  } catch {
    showAlert(t('common.fileOpenErrorTitle'), t('common.fileOpenErrorMsg'));
    return false;
  }
}

/**
 * A file's size for people: "180 KB", "1.2 MB" ("1,2 MB" in Serbian). Under 1 KB reads 1 KB;
 * nothing for 0 or less.
 */
export function formatFileSize(bytes: number, t: Translate): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024 * 1024) {
    return t('common.fileSizeKb', { n: formatNumber(Math.max(1, Math.round(bytes / 1024))) });
  }
  return t('common.fileSizeMb', {
    n: formatNumber(bytes / (1024 * 1024), { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
  });
}
