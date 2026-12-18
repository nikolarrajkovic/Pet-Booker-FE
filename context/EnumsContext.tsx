import React, {
  createContext,
  useState,
  useContext,
  useEffect,
  useMemo,
  useRef,
  ReactNode,
} from 'react';
import { fetchEnums, EnumsData } from '../services/enums';
import { getErrorMessage } from '../services/http';
import { registerServiceProviderTypeLabels } from '../services/service-providers';
import { useLocale } from './LocaleContext';
import { useToast } from './ToastContext';

type EnumsContextType = {
  enums: EnumsData | null;
  isLoading: boolean;
};

const EnumsContext = createContext<EnumsContextType | undefined>(undefined);

export const EnumsProvider = ({ children }: { children: ReactNode }) => {
  const { language } = useLocale();
  const { showError } = useToast();
  const [enums, setEnums] = useState<EnumsData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  // Which language the cached enums were fetched for — a ref, not state, so recording it
  // can't itself re-run the effect that sets it.
  const loadedForLanguage = useRef<string | null>(null);

  useEffect(() => {
    // Loaded signed in or not: /enums is public (guests browse the catalogue, app review G7), and
    // its labels do not depend on who is asking.
    // Cached *for this language* — no need to fetch again. The cache used to be keyed on
    // nothing but "have we fetched yet?", and /enums is localized by Accept-Language, so
    // every label it feeds (service types, booking states, species…) stayed frozen in
    // whatever language was active at login: switching to Serbian translated the chrome
    // while the labels beside it stayed English until the next logout.
    if (loadedForLanguage.current === language) return;

    let cancelled = false;

    const load = async () => {
      setIsLoading(true);
      try {
        const data = await fetchEnums();
        if (!cancelled) {
          loadedForLanguage.current = language;
          setEnums(data);
          // Feed the serviceProviderType displayNames into the service-type label
          // resolver so labels everywhere come from /enums, not a static map.
          registerServiceProviderTypeLabels(data.serviceProviderType);
        }
      } catch (error) {
        if (!cancelled) {
          showError(getErrorMessage(error, 'Some app data could not be loaded. Please try again.'));
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    load();

    return () => {
      cancelled = true;
    };
  }, [language, showError]);

  // One value object per change, not per render: a new object re-renders every reader of the
  // context, and a toast showing and going re-rendered most of the app twice (review 2026-12-16,
  // T21).
  const value = useMemo(() => ({ enums, isLoading }), [enums, isLoading]);

  return <EnumsContext.Provider value={value}>{children}</EnumsContext.Provider>;
};

export const useEnums = () => {
  const context = useContext(EnumsContext);
  if (!context) {
    throw new Error('useEnums must be used within EnumsProvider');
  }
  return context;
};
