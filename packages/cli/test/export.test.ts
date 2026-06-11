import { openAsBlob } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { openDocument } from '@siquesterplus/core';
import { describe, expect, it } from 'vitest';
import { parse as yamlParse } from 'yaml';

import { fixturePath, run, withTempDir } from './helpers.js';

interface ExportedPackage {
  name: string;
  rounds: {
    name: string;
    themes: { questions: { price: number; params: { name: string }[] }[] }[];
  }[];
  media: Record<string, { name: string }[]>;
}

describe('siq export', () => {
  it('exports the golden fixture to JSON on stdout', async () => {
    const file = fixturePath('SIGameTestNew.siq');
    const result = await run(['export', file]);
    expect(result.code).toBe(0);

    const data = JSON.parse(result.stdout) as ExportedPackage;
    const doc = await openDocument(await openAsBlob(file));

    expect(data.name).toBe(doc.package.name);
    expect(data.rounds).toHaveLength(doc.package.rounds.length);
    expect(data.rounds[0]!.themes[0]!.questions[0]!.params.length).toBeGreaterThan(0);
    await doc.container?.close();
  });

  it('writes YAML when the output extension is .yaml', async () => {
    await withTempDir(async (dir) => {
      const out = join(dir, 'pkg.yaml');
      const result = await run(['export', fixturePath('test.siq'), '-o', out]);
      expect(result.code).toBe(0);
      expect(result.stdout).toContain(out);

      const data = yamlParse(await readFile(out, 'utf8')) as ExportedPackage;
      expect(typeof data.name).toBe('string');
      expect(Array.isArray(data.rounds)).toBe(true);
      expect(data.media.Images!.length).toBeGreaterThan(0);
    });
  });

  it('honors an explicit --format yaml to stdout', async () => {
    const result = await run(['export', fixturePath('test.siq'), '--format', 'yaml']);
    expect(result.code).toBe(0);
    const data = yamlParse(result.stdout) as ExportedPackage;
    expect(Array.isArray(data.rounds)).toBe(true);
  });

  it('rejects an unknown format with a usage error', async () => {
    const result = await run(['export', fixturePath('test.siq'), '--format', 'xml']);
    expect(result.code).toBe(2);
  });
});
