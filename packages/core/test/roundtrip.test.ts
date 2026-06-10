/**
 * Gates 2 and 3 of the byte-fidelity contract (siq-format.md §6.2-6.3):
 * semantic round-trip (read → write → re-read → deep-equal) and write
 * idempotence on every fixture, v4 included (the upgrade rewrites v4 content,
 * but the upgraded model must be stable from the first write on).
 */

import { describe, expect, it } from 'vitest';

import { readContentXml } from '../src/xml/readContentXml.js';
import { writeContentXml } from '../src/xml/writeContentXml.js';
import { extractZipEntry, readFixture } from './helpers.js';

const SIQ_FIXTURES = ['SIGameTestNew.siq', 'SIGameTest.siq', 'test.siq'];
const XML_FIXTURES = [
  'ScriptTest.xml',
  'AdvancedTypesTest.xml',
  'ContentPlacementTest.xml',
  'GlobalDataTest.xml',
];

async function loadContentXml(fixture: string): Promise<Uint8Array> {
  const data = await readFixture(fixture);
  return fixture.endsWith('.siq') ? extractZipEntry(data, 'content.xml') : data;
}

describe.each([...SIQ_FIXTURES, ...XML_FIXTURES])('round-trip: %s', (fixture) => {
  it('read → write → re-read yields a deep-equal model', async () => {
    const source = await loadContentXml(fixture);

    const first = readContentXml(source);
    const written = writeContentXml(first.package, first.fileHashes);
    const second = readContentXml(written);

    expect(second.package).toEqual(first.package);
    expect(second.fileHashes).toEqual(first.fileHashes);
  });

  it('is byte-stable after the first write', async () => {
    const source = await loadContentXml(fixture);

    const first = readContentXml(source);
    const written = writeContentXml(first.package, first.fileHashes);
    const reread = readContentXml(written);
    const rewritten = writeContentXml(reread.package, reread.fileHashes);

    expect(Buffer.from(rewritten).equals(Buffer.from(written))).toBe(true);
  });
});
