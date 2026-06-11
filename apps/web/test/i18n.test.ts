import { describe, expect, it } from 'vitest';

import { en } from '../src/i18n/en.js';
import { ru } from '../src/i18n/ru.js';

interface Tree {
  [key: string]: string | Tree;
}

/** Flattens to dot-keys, stripping i18next plural suffixes so en (_one/_other)
 * and ru (_one/_few/_many) compare on their base key. */
function baseKeys(tree: Tree, prefix = ''): Set<string> {
  const keys = new Set<string>();
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix === '' ? key : `${prefix}.${key}`;
    if (typeof value === 'string') {
      keys.add(path.replace(/_(zero|one|two|few|many|other)$/, ''));
    } else {
      for (const nested of baseKeys(value, path)) keys.add(nested);
    }
  }
  return keys;
}

describe('i18n catalogs', () => {
  it('has identical base keys in en and ru (modulo plural suffixes)', () => {
    const enKeys = [...baseKeys(en)].sort();
    const ruKeys = [...baseKeys(ru)].sort();
    expect(ruKeys).toEqual(enKeys);
  });

  it('uses no empty strings', () => {
    const collect = (tree: Tree): string[] =>
      Object.values(tree).flatMap((v) => (typeof v === 'string' ? [v] : collect(v)));
    expect(collect(en as Tree).every((s) => s.length > 0)).toBe(true);
    expect(collect(ru as Tree).every((s) => s.length > 0)).toBe(true);
  });
});
