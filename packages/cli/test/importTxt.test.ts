import { openAsBlob } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { openDocument } from '@siquesterplus/core';
import { describe, expect, it } from 'vitest';

import { run, withTempDir } from './helpers.js';

const SAMPLE_EN = `# comment line
Round: First round
Theme: Capitals
100. Capital of France
Answer: Paris
200. Capital of Japan
   spread over two lines
Answer: Tokyo
Answer: Edo

Theme: Math
100. 2 + 2
Answer: 4
`;

const SAMPLE_RU = `Тема: Столицы
100. Столица Франции
Ответ: Париж
`;

describe('siq import txt', () => {
  it('imports the happy-path english format', async () => {
    await withTempDir(async (dir) => {
      const input = join(dir, 'quiz.txt');
      const output = join(dir, 'quiz.siq');
      await writeFile(input, SAMPLE_EN);

      const result = await run([
        'import',
        'txt',
        input,
        '-o',
        output,
        '--name',
        'Imported',
        '--author',
        'Tester',
      ]);
      expect(result.stderr).toBe('');
      expect(result.code).toBe(0);

      const doc = await openDocument(await openAsBlob(output));
      const pkg = doc.package;

      expect(pkg.name).toBe('Imported');
      expect(pkg.info.authors).toEqual(['Tester']);
      expect(pkg.rounds).toHaveLength(1);
      expect(pkg.rounds[0]!.name).toBe('First round');
      expect(pkg.rounds[0]!.themes.map((theme) => theme.name)).toEqual(['Capitals', 'Math']);

      const capitals = pkg.rounds[0]!.themes[0]!;
      expect(capitals.questions.map((q) => q.price)).toEqual([100, 200]);
      expect(capitals.questions[0]!.right).toEqual(['Paris']);
      // continuation line appended to the question text
      const item = capitals.questions[1]!.parameters.get('question')!.contentValue![0]!;
      expect(item.value).toBe('Capital of Japan\nspread over two lines');
      // repeated Answer: lines collect multiple right answers
      expect(capitals.questions[1]!.right).toEqual(['Tokyo', 'Edo']);
      await doc.container?.close();
    });
  });

  it('imports russian keywords and defaults the round name', async () => {
    await withTempDir(async (dir) => {
      const input = join(dir, 'тест.txt');
      const output = join(dir, 'тест.siq');
      await writeFile(input, SAMPLE_RU);

      const result = await run(['import', 'txt', input, '-o', output, '--lang', 'ru'], {});
      expect(result.code).toBe(0);

      const doc = await openDocument(await openAsBlob(output));
      // package name defaults to the input file name
      expect(doc.package.name).toBe('тест');
      expect(doc.package.rounds[0]!.name).toBe('1-й раунд');
      expect(doc.package.rounds[0]!.themes[0]!.questions[0]!.right).toEqual(['Париж']);
      // no --author: no empty author entry
      expect(doc.package.info.authors).toEqual([]);
      await doc.container?.close();
    });
  });

  it('reports the line number of an answer before any question', async () => {
    await withTempDir(async (dir) => {
      const input = join(dir, 'bad.txt');
      await writeFile(input, 'Theme: T\nAnswer: oops\n');

      const result = await run(['import', 'txt', input, '-o', join(dir, 'out.siq')]);
      expect(result.code).toBe(1);
      expect(result.stderr).toContain(':2:');
    });
  });

  it('rejects an input without any themes', async () => {
    await withTempDir(async (dir) => {
      const input = join(dir, 'empty.txt');
      await writeFile(input, '# nothing here\n');

      const result = await run(['import', 'txt', input, '-o', join(dir, 'out.siq')]);
      expect(result.code).toBe(1);
    });
  });

  it('passes validate after import', async () => {
    await withTempDir(async (dir) => {
      const input = join(dir, 'quiz.txt');
      const output = join(dir, 'quiz.siq');
      await writeFile(input, SAMPLE_EN);
      await run(['import', 'txt', input, '-o', output]);

      const result = await run(['validate', output, '--json']);
      expect(result.code).toBe(0);
    });
  });
});
