/**
 * i18next wiring (EN + RU). Every user-facing string of the CLI goes through
 * the translator; JSON output stays unlocalized by design (io.ts).
 *
 * Language pick order: `--lang` → `SIQ_LANG` → `LC_ALL`/`LC_MESSAGES`/`LANG` → en.
 * `--lang` is read by pre-scanning argv because the command descriptions
 * themselves are localized before parsing starts.
 */

import i18next, { type TFunction } from 'i18next';

import { en } from './locales/en.js';
import { ru } from './locales/ru.js';

export type Translator = TFunction;

export const SUPPORTED_LANGUAGES = ['en', 'ru'] as const;

export type Language = (typeof SUPPORTED_LANGUAGES)[number];

function asLanguage(value: string): Language | undefined {
  const code = value.slice(0, 2).toLowerCase();
  return SUPPORTED_LANGUAGES.find((lang) => lang === code);
}

export function detectLanguage(
  argv: readonly string[],
  env: Readonly<Record<string, string | undefined>> = process.env,
): Language {
  const candidates: (string | undefined)[] = [];

  for (const [index, arg] of argv.entries()) {
    if (arg === '--lang') {
      candidates.push(argv[index + 1]);
    } else if (arg.startsWith('--lang=')) {
      candidates.push(arg.slice('--lang='.length));
    }
  }

  candidates.push(env.SIQ_LANG, env.LC_ALL, env.LC_MESSAGES, env.LANG);

  for (const candidate of candidates) {
    if (candidate === undefined || candidate === '') {
      continue;
    }

    const lang = asLanguage(candidate);

    if (lang !== undefined) {
      return lang;
    }
  }

  return 'en';
}

export async function createTranslator(lang: Language): Promise<Translator> {
  // i18next prints a sponsor notice to stdout on init unless this flag (or
  // I18NEXT_NO_SUPPORT_NOTICE / NODE_ENV=production) is set; stdout belongs
  // to command output here, notably the single JSON document of --json runs
  Reflect.set(globalThis, '__i18next_supportNoticeShown', true);

  const instance = i18next.createInstance();

  return instance.init({
    lng: lang,
    fallbackLng: 'en',
    resources: {
      en: { translation: en },
      ru: { translation: ru },
    },
    interpolation: { escapeValue: false },
  });
}
