import { en, type TranslationCatalog } from './en';

export type Locale = 'en';

// Language architecture: UI strings are accessed through a catalogue so a
// Bahasa Melayu catalogue can be added without restructuring components.
const catalogues: Record<Locale, TranslationCatalog> = {
  en,
};

export function getCatalogue(locale: Locale = 'en'): TranslationCatalog {
  return catalogues[locale] ?? en;
}

export function useI18n(): TranslationCatalog {
  return getCatalogue('en');
}
