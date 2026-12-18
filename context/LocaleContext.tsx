import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  ReactNode,
} from 'react';
import { Platform } from 'react-native';
import {
  ensureLanguage,
  translate,
  tEnumLabel,
  type Language,
  type TranslationKey,
  type EnumName,
} from '../i18n';
import { getLanguage, saveLanguage } from '../services/locale-storage';
import { registerApiLanguage } from '../services/http';
import { registerDateLanguage } from '../i18n/dates';
import { pluralForm } from '../i18n/plural';

type TFn = (key: TranslationKey, params?: Record<string, string | number>) => string;
/**
 * A counted phrase in the form the number takes ("1 review", "2 recenzije", "5 отзывов"). The
 * keys name the one / few / many forms (English repeats its plural as `few`); the count is
 * passed as both `{n}` and `{count}`.
 */
type TPluralFn = (
  n: number,
  keys: { one: TranslationKey; few: TranslationKey; many: TranslationKey },
  params?: Record<string, string | number>
) => string;
type TEnumFn = (enumName: EnumName, value: number | null | undefined, fallback?: string) => string;

type LocaleContextType = {
  language: Language;
  /** False until the user has picked a language (drives the first-run chooser). */
  hasChosen: boolean;
  /** True while the persisted language is being restored on app start. */
  isLoading: boolean;
  setLanguage: (lang: Language) => void;
  t: TFn;
  tPlural: TPluralFn;
  tEnum: TEnumFn;
};

const LocaleContext = createContext<LocaleContextType | undefined>(undefined);

export const LocaleProvider = ({ children }: { children: ReactNode }) => {
  // Default to English for rendering behind the first-run chooser; the real
  // choice is restored from storage (or picked by the user) below.
  const [language, setLanguageState] = useState<Language>('en');
  const [hasChosen, setHasChosen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const stored = await getLanguage();
        // On the web the dictionary is a file of its own: the app stays on its loading screen
        // until it is here, rather than drawing in English and then switching.
        if (stored) await ensureLanguage(stored).catch(() => {});
        if (cancelled) return;
        if (stored) {
          setLanguageState(stored);
          setHasChosen(true);
          registerApiLanguage(stored);
          registerDateLanguage(stored);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const setLanguage = useCallback((lang: Language) => {
    // Persist best-effort; failure just means we ask again next cold start.
    saveLanguage(lang).catch(() => {});
    // Switched once its dictionary is here (fetched on the web, at once on a phone); a fetch
    // that fails still switches, and the missing text falls back to English.
    void ensureLanguage(lang)
      .catch(() => {})
      .then(() => {
        setLanguageState(lang);
        setHasChosen(true);
        // Backend localizes validation messages / notifications / emails from the
        // Accept-Language header — keep the HTTP layer in sync with the UI language.
        registerApiLanguage(lang);
        // View-model builders format dates outside React; keep them on the UI language too.
        registerDateLanguage(lang);
      });
  }, []);

  // The page's language on the web, so a screen reader reads Serbian and Russian in their own
  // voice: `<html lang>` stayed `en` whatever was chosen (review 2026-12-16, T22). Serbian is
  // written in Latin script here, which is what `sr-Latn` says; a bare `sr` reads as Cyrillic.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    document.documentElement.lang = language === 'sr' ? 'sr-Latn' : language;
  }, [language]);

  const t = useCallback<TFn>((key, params) => translate(language, key, params), [language]);
  const tPlural = useCallback<TPluralFn>(
    (n, keys, params) =>
      translate(language, keys[pluralForm(language, n)], { n, count: n, ...params }),
    [language]
  );
  const tEnum = useCallback<TEnumFn>(
    (enumName, value, fallback) => tEnumLabel(language, enumName, value, fallback),
    [language]
  );

  const value = useMemo(
    () => ({ language, hasChosen, isLoading, setLanguage, t, tPlural, tEnum }),
    [language, hasChosen, isLoading, setLanguage, t, tPlural, tEnum]
  );

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
};

export const useLocale = () => {
  const context = useContext(LocaleContext);
  if (!context) {
    throw new Error('useLocale must be used within LocaleProvider');
  }
  return context;
};
