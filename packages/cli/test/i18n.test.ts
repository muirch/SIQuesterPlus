import { describe, expect, it } from 'vitest';

import { createTranslator, detectLanguage } from '../src/i18n.js';
import { en } from '../src/locales/en.js';
import { ru } from '../src/locales/ru.js';

/** Flattens a catalog to dot-joined keys with plural suffixes stripped. */
function catalogKeys(value: unknown, prefix = ''): Set<string> {
  const keys = new Set<string>();

  if (typeof value !== 'object' || value === null) {
    return keys;
  }

  for (const [key, child] of Object.entries(value)) {
    const path = prefix === '' ? key : `${prefix}.${key}`;

    if (typeof child === 'string') {
      keys.add(path.replace(/_(one|few|many|other)$/, ''));
    } else {
      for (const nested of catalogKeys(child, path)) {
        keys.add(nested);
      }
    }
  }

  return keys;
}

describe('locale catalogs', () => {
  it('en and ru cover the same keys (modulo plural forms)', () => {
    expect([...catalogKeys(ru)].sort()).toEqual([...catalogKeys(en)].sort());
  });

  it('has no empty strings', () => {
    for (const catalog of [en, ru]) {
      const visit = (value: unknown): void => {
        if (typeof value === 'string') {
          expect(value).not.toBe('');
        } else if (typeof value === 'object' && value !== null) {
          Object.values(value).forEach(visit);
        }
      };
      visit(catalog);
    }
  });
});

describe('detectLanguage', () => {
  it('prefers --lang over environment', () => {
    expect(detectLanguage(['validate', '--lang', 'ru'], { LANG: 'en_US.UTF-8' })).toBe('ru');
    expect(detectLanguage(['--lang=ru'], {})).toBe('ru');
  });

  it('falls back through SIQ_LANG and LANG to en', () => {
    expect(detectLanguage([], { SIQ_LANG: 'ru' })).toBe('ru');
    expect(detectLanguage([], { LANG: 'ru_RU.UTF-8' })).toBe('ru');
    expect(detectLanguage([], { LANG: 'de_DE.UTF-8' })).toBe('en');
    expect(detectLanguage([], {})).toBe('en');
  });

  it('ignores unsupported --lang values', () => {
    expect(detectLanguage(['--lang', 'fr'], {})).toBe('en');
  });
});

describe('translator', () => {
  it('applies russian plural rules', async () => {
    const t = await createTranslator('ru');
    expect(t('common.rounds', { count: 1 })).toBe('1 раунд');
    expect(t('common.rounds', { count: 3 })).toBe('3 раунда');
    expect(t('common.rounds', { count: 7 })).toBe('7 раундов');
  });

  it('applies english plural rules', async () => {
    const t = await createTranslator('en');
    expect(t('common.entries', { count: 1 })).toBe('1 entry');
    expect(t('common.entries', { count: 2 })).toBe('2 entries');
  });
});
