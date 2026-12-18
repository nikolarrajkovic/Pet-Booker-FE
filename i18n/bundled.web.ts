// On the web every byte of the entry file is read before the first screen draws, and the Serbian
// and Russian dictionaries were about half of the app's own code in it (review 2026-12-16, T21).
// Each is its own file, fetched when that language is chosen or restored (LocaleContext).
import type { TranslationDict } from './index';
import type { Language } from './types';

export const bundledDictionaries: Partial<Record<Language, TranslationDict>> = {};

export function loadDictionary(lang: Exclude<Language, 'en'>): Promise<TranslationDict> {
  return lang === 'sr'
    ? import('./sr').then((m) => m.default)
    : import('./ru').then((m) => m.default);
}
