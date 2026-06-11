import { join } from 'node:path';

import {
  addFile,
  createContentItem,
  createDocument,
  createQuestion,
  createRound,
  createTheme,
  saveDocument,
  type SiqDocument,
} from '@siquesterplus/core';
import { describe, expect, it } from 'vitest';

import { fileWritable } from '../src/lib/files.js';
import { fixturePath, run, withTempDir } from './helpers.js';

/** A minimal package with one question referencing `image.value`. */
function docWithImageRef(imageValue: string): SiqDocument {
  const doc = createDocument('Test', 'Tester');
  const round = createRound('R1');
  const theme = createTheme('T1');
  const question = createQuestion(100);

  const item = createContentItem('image', imageValue);
  item.isRef = true;
  question.parameters.set('question', {
    type: 'content',
    isRef: false,
    simpleValue: '',
    contentValue: [item],
  });
  question.right = ['answer'];

  theme.questions.push(question);
  round.themes.push(theme);
  doc.package.rounds.push(round);
  return doc;
}

async function save(doc: SiqDocument, path: string): Promise<void> {
  await saveDocument(doc, fileWritable(path));
}

describe('siq validate', () => {
  it('passes the golden fixture without errors', async () => {
    const result = await run(['validate', fixturePath('SIGameTestNew.siq'), '--json']);
    const report = JSON.parse(result.stdout) as { errorCount: number; issues: unknown[] };

    expect(report.errorCount).toBe(0);
    expect(result.code).toBe(0);
  });

  it('exits 1 on a broken media reference and reports it in JSON', async () => {
    await withTempDir(async (dir) => {
      const file = join(dir, 'broken.siq');
      await save(docWithImageRef('missing.png'), file);

      const result = await run(['validate', file, '--json']);
      expect(result.code).toBe(1);

      const report = JSON.parse(result.stdout) as {
        errorCount: number;
        issues: { code: string; severity: string; path: string }[];
      };
      expect(report.errorCount).toBeGreaterThan(0);
      expect(report.issues.some((issue) => issue.code === 'broken-media-ref')).toBe(true);
    });
  });

  it('prints localized issues in human mode', async () => {
    await withTempDir(async (dir) => {
      const file = join(dir, 'broken.siq');
      await save(docWithImageRef('missing.png'), file);

      const result = await run(['validate', file, '--lang', 'ru'], {});
      expect(result.code).toBe(1);
      expect(result.stderr).toContain('ошибка');
      expect(result.stdout).toContain('ошибка'); // summary line counts
    });
  });

  it('enforces quality rules only with --quality', async () => {
    await withTempDir(async (dir) => {
      const file = join(dir, 'quality.siq');
      const doc = docWithImageRef('photo.bin');
      // 2 MB over the 1 MB image cap, and a non-whitelisted extension
      addFile(doc, 'Images', 'photo.bin', new Uint8Array(2 * 1024 * 1024));
      await save(doc, file);

      const plain = await run(['validate', file]);
      expect(plain.code).toBe(0);

      const quality = await run(['validate', file, '--quality', '--json']);
      expect(quality.code).toBe(1);

      const report = JSON.parse(quality.stdout) as { issues: { code: string }[] };
      const codes = report.issues.map((issue) => issue.code);
      expect(codes).toContain('quality-extension');
      expect(codes).toContain('quality-file-size');
    });
  });

  it('exits 1 with a localized error for a missing file', async () => {
    const result = await run(['validate', '/nonexistent/x.siq']);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain('file not found');
  });
});
