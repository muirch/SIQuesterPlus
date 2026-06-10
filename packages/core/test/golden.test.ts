/**
 * Gate 1 of the byte-fidelity contract (siq-format.md §6.1): content.xml of the
 * v5 golden fixtures re-emits byte-identical after a read → write cycle.
 */

import { describe, expect, it } from 'vitest';

import { readContentXml } from '../src/xml/readContentXml.js';
import { writeContentXml } from '../src/xml/writeContentXml.js';
import { extractZipEntry, readFixture } from './helpers.js';

describe.each(['SIGameTestNew.siq', 'test.siq'])('golden byte-identity: %s', (fixture) => {
  it('re-emits content.xml byte-identically', async () => {
    const original = await extractZipEntry(await readFixture(fixture), 'content.xml');
    const { package: pkg, fileHashes } = readContentXml(original);

    const emitted = writeContentXml(pkg, fileHashes);

    expect(emitted.length).toBe(original.length);
    expect(Buffer.from(emitted).equals(Buffer.from(original))).toBe(true);
  });
});
