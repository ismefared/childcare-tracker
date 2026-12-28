import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { en, type TranslationCatalog } from './en';
import { msPhrases } from './ms';

export type Locale = 'en' | 'ms';

export const LOCALES: { value: Locale; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'ms', label: 'Bahasa Melayu' },
];

const STORAGE_KEY = 'childcare.locale';

function readStoredLocale(): Locale {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === 'en' || stored === 'ms') return stored;
  } catch {
    // localStorage may be unavailable.
  }
  return 'en';
}

export function getCatalogue(locale: Locale = 'en'): TranslationCatalog {
  if (locale === 'ms') {
    return {
      ...en,
      nav: {
        dashboard: msPhrases['Home'],
        children: msPhrases['Children'],
        growth: msPhrases['Growth'],
        medication: msPhrases['Dosage'],
        history: msPhrases['History'],
        reports: msPhrases['Reports'],
        settings: msPhrases['Settings'],
      },
      app: {
        ...en.app,
        tagline: msPhrases['Rekod kesihatan anak tempatan'],
        localOnly: msPhrases['Rekod tempatan'],
      },
      common: {
        save: msPhrases['Save'],
        cancel: msPhrases['Cancel'],
        edit: msPhrases['Edit'],
        delete: msPhrases['Delete'],
        add: msPhrases['Add'],
        close: msPhrases['Close'],
        back: msPhrases['Back'],
        loading: msPhrases['Loading…'],
        none: msPhrases['None recorded'],
        notRecorded: msPhrases['Not recorded'],
        confirm: msPhrases['Confirm'],
        download: msPhrases['Download'],
        print: msPhrases['Generate PDF'],
        retry: msPhrases['Try again'],
        showArchived: msPhrases['Show archived'],
        language: msPhrases['Language'],
        theme: msPhrases['Theme'],
        light: msPhrases['Light'],
        dark: msPhrases['Dark'],
        system: msPhrases['System'],
        collapse: msPhrases['Collapse'],
        expand: msPhrases['Expand'],
        selectedChild: msPhrases['Selected child'],
      },
      a11y: {
        skipToContent: msPhrases['Skip to main content'],
        openMenu: msPhrases['Open navigation menu'],
        closeMenu: msPhrases['Close navigation menu'],
        toggleTheme: msPhrases['Toggle colour theme'],
        primaryNav: msPhrases['Primary'],
        mobileNav: msPhrases['Primary mobile navigation'],
        selectLanguage: msPhrases['Select language'],
      },
    };
  }
  return en;
}

interface I18nContextValue extends TranslationCatalog {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: string, values?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue | undefined>(undefined);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(readStoredLocale);

  useEffect(() => {
    document.documentElement.lang = locale === 'ms' ? 'ms' : 'en';
    try {
      window.localStorage.setItem(STORAGE_KEY, locale);
    } catch {
      // UI preference persistence is best-effort.
    }
  }, [locale]);

  const setLocale = useCallback((next: Locale) => setLocaleState(next), []);

  const t = useCallback(
    (key: string, values?: Record<string, string | number>) => {
      let text = locale === 'ms' ? (msPhrases[key] ?? key) : key;
      if (values) {
        for (const [name, value] of Object.entries(values)) {
          text = text.replaceAll(`{{${name}}}`, String(value));
        }
      }
      return text;
    },
    [locale],
  );

  const value = useMemo<I18nContextValue>(
    () => ({ ...getCatalogue(locale), locale, setLocale, t }),
    [locale, setLocale, t],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext);
  if (!context) throw new Error('useI18n must be used inside I18nProvider');
  return context;
}

export type { TranslationCatalog };
