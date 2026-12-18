// On a phone the app is one bundle read from the device, so every dictionary is in it from the
// start and there is nothing to wait for. The web build loads them on demand (bundled.web.ts).
import type { TranslationDict } from './index';
import type { Language } from './types';
import sr from './sr';
import ru from './ru';

export const bundledDictionaries: Partial<Record<Language, TranslationDict>> = { sr, ru };

export function loadDictionary(lang: Exclude<Language, 'en'>): Promise<TranslationDict> {
  return Promise.resolve(lang === 'sr' ? sr : ru);
}
