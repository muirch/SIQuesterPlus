import { openAsBlob } from 'node:fs';

import { openDocument, packageStats } from '@siquesterplus/core';
import { describe, expect, it } from 'vitest';

import { fixturePath, run } from './helpers.js';

describe('siq stats', () => {
  it('matches core packageStats on the golden fixture (--json)', async () => {
    const file = fixturePath('SIGameTestNew.siq');
    const result = await run(['stats', file, '--json']);
    expect(result.code).toBe(0);

    const report = JSON.parse(result.stdout) as {
      name: string;
      roundCount: number;
      themeCount: number;
      questionCount: number;
      media: Record<string, { fileCount: number; totalBytes: number }>;
    };

    const doc = await openDocument(await openAsBlob(file));
    const expected = packageStats(doc);

    expect(report.name).toBe(doc.package.name);
    expect(report.roundCount).toBe(expected.roundCount);
    expect(report.themeCount).toBe(expected.themeCount);
    expect(report.questionCount).toBe(expected.questionCount);
    expect(report.media).toEqual(expected.media);
    await doc.container?.close();
  });

  it('prints a human summary with media sizes', async () => {
    const result = await run(['stats', fixturePath('test.siq')]);
    expect(result.code).toBe(0);
    expect(result.stdout).toContain('Name:');
    expect(result.stdout).toContain('Total media size:');
  });

  it('prints a russian summary with --lang ru', async () => {
    const result = await run(['stats', fixturePath('test.siq'), '--lang', 'ru'], {});
    expect(result.code).toBe(0);
    expect(result.stdout).toContain('Название:');
  });

  it('exits 1 for a missing file', async () => {
    const result = await run(['stats', '/nonexistent/x.siq']);
    expect(result.code).toBe(1);
  });
});
