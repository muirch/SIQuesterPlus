/**
 * i18next wiring for the web editor (EN + RU). Language is detected from a
 * persisted choice, then the browser, defaulting to English. Type-safe `t`
 * keys come from the English catalog (see react-i18next.d.ts).
 */
import i18n from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import { initReactI18next } from 'react-i18next';

import { en } from './en.js';
import { ru } from './ru.js';

export const SUPPORTED_LANGUAGES = ['en', 'ru'] as const;
export type Language = (typeof SUPPORTED_LANGUAGES)[number];

export const LANGUAGE_STORAGE_KEY = 'siq.lang';

await i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: en },
      ru: { translation: ru },
    },
    fallbackLng: 'en',
    supportedLngs: SUPPORTED_LANGUAGES,
    nonExplicitSupportedLngs: true,
    interpolation: { escapeValue: false },
    detection: {
      order: ['localStorage', 'navigator'],
      lookupLocalStorage: LANGUAGE_STORAGE_KEY,
      caches: ['localStorage'],
    },
  });

export async function setLanguage(lang: Language): Promise<void> {
  await i18n.changeLanguage(lang);
}

export function currentLanguage(): Language {
  const base = i18n.resolvedLanguage ?? i18n.language;
  return base === 'ru' ? 'ru' : 'en';
}

export default i18n;
