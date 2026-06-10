import { readFile } from 'node:fs/promises';
import { Uint8ArrayReader, ZipReader, configure } from '@zip.js/zip.js';
import { describe, expect, it } from 'vitest';
import { escapeUriString, unescapeDataString } from '../src/zip/escape.js';

// Logical name ↔ escaped zip entry name pairs. The first two are the exact media entry
// names found in the upstream fixture test.siq (written by the original C# editor).
const PAIRS: readonly [logical: string, escaped: string][] = [
  [
    '[alliance]  King of Baking Kim Tak Goo E17-0-47-21-574.jpg',
    '[alliance]%20%20King%20of%20Baking%20Kim%20Tak%20Goo%20E17-0-47-21-574.jpg',
  ],
  ['videoplayback (8)_2 (1).mp4', 'videoplayback%20(8)_2%20(1).mp4'],
  ['plain-name_1.png', 'plain-name_1.png'],
  ['привет.png', '%D0%BF%D1%80%D0%B8%D0%B2%D0%B5%D1%82.png'],
  [
    'Вопрос №5 (финал).mp3',
    '%D0%92%D0%BE%D0%BF%D1%80%D0%BE%D1%81%20%E2%84%965%20(%D1%84%D0%B8%D0%BD%D0%B0%D0%BB).mp3',
  ],
  ['100%.jpg', '100%25.jpg'],
  ["a+b,c;d=e!f$g&h'i.png", "a+b,c;d=e!f$g&h'i.png"],
  ['x[1]@(2):y.gif', 'x[1]@(2):y.gif'],
  ['tab\there.txt', 'tab%09here.txt'],
];

describe('escapeUriString (.NET Uri.EscapeUriString port)', () => {
  it.each(PAIRS)('escapes %j to %j', (logical, escaped) => {
    expect(escapeUriString(logical)).toBe(escaped);
  });

  it('keeps every RFC 3986 reserved character literal', () => {
    const reserved = ":/?#[]@!$&'()*+,;=";
    expect(escapeUriString(reserved)).toBe(reserved);
  });

  it('escapes the percent sign itself', () => {
    expect(escapeUriString('%')).toBe('%25');
  });

  it('differs from encodeURI on square brackets (RFC 3986 vs 2396)', () => {
    expect(escapeUriString('[a]')).toBe('[a]');
    expect(encodeURI('[a]')).toBe('%5Ba%5D');
  });

  it('produces only ASCII output', () => {
    for (const [logical] of PAIRS) {
      // eslint-disable-next-line no-control-regex
      expect(escapeUriString(logical)).toMatch(/^[\x00-\x7F]*$/);
    }
  });
});

describe('unescapeDataString (.NET Uri.UnescapeDataString port)', () => {
  it.each(PAIRS)('decodes back to %j', (logical, escaped) => {
    expect(unescapeDataString(escaped)).toBe(logical);
  });

  it('round-trips every pair', () => {
    for (const [logical] of PAIRS) {
      expect(unescapeDataString(escapeUriString(logical))).toBe(logical);
    }
  });

  it('decodes lowercase hex digits', () => {
    expect(unescapeDataString('%d0%bf')).toBe('п');
  });

  it('also decodes sequences that escaping keeps literal', () => {
    expect(unescapeDataString('%2F%3A')).toBe('/:');
  });

  it('leaves malformed sequences untouched', () => {
    expect(unescapeDataString('%')).toBe('%');
    expect(unescapeDataString('%Z9.png')).toBe('%Z9.png');
    expect(unescapeDataString('50%')).toBe('50%');
  });

  it('leaves invalid UTF-8 runs escaped', () => {
    expect(unescapeDataString('%FF%FE.bin')).toBe('%FF%FE.bin');
  });
});

describe('test.siq fixture (entries written by the original C# container)', () => {
  it('unescapes real media entry names to their logical names', async () => {
    configure({ useWebWorkers: false });
    const data = await readFile(new URL('./fixtures/test.siq', import.meta.url));
    const reader = new ZipReader(new Uint8ArrayReader(new Uint8Array(data)));
    try {
      const entryNames = (await reader.getEntries()).map((entry) => entry.filename);

      expect(entryNames).toContain(
        'Images/[alliance]%20%20King%20of%20Baking%20Kim%20Tak%20Goo%20E17-0-47-21-574.jpg',
      );
      expect(entryNames).toContain('Video/videoplayback%20(8)_2%20(1).mp4');

      const logicalNames = entryNames
        .filter((name) => name.startsWith('Images/') || name.startsWith('Video/'))
        .map((name) => unescapeDataString(name.slice(name.indexOf('/') + 1)));

      expect(logicalNames).toEqual([
        '[alliance]  King of Baking Kim Tak Goo E17-0-47-21-574.jpg',
        'videoplayback (8)_2 (1).mp4',
      ]);

      // Re-escaping the logical names must reproduce the original entry names.
      for (const name of entryNames) {
        if (!name.startsWith('Images/') && !name.startsWith('Video/')) continue;
        const slash = name.indexOf('/');
        const logical = unescapeDataString(name.slice(slash + 1));
        expect(escapeUriString(logical)).toBe(name.slice(slash + 1));
      }
    } finally {
      await reader.close();
    }
  });
});
