import { openAsBlob } from 'node:fs';
import { join } from 'node:path';

import { openDocument, RoundTypes } from '@siquesterplus/core';
import { describe, expect, it } from 'vitest';

import { run, withTempDir } from './helpers.js';

describe('siq new', () => {
  it('creates a classic package that core reads back', async () => {
    await withTempDir(async (dir) => {
      const file = join(dir, 'quiz.siq');
      const result = await run([
        'new',
        file,
        '--name',
        'My Quiz',
        '--author',
        'Tester',
        '--rounds',
        '2',
        '--themes',
        '3',
        '--questions',
        '4',
      ]);

      expect(result.stderr).toBe('');
      expect(result.code).toBe(0);
      expect(result.stdout).toContain(file);

      const doc = await openDocument(await openAsBlob(file));
      const pkg = doc.package;

      expect(pkg.name).toBe('My Quiz');
      expect(pkg.info.authors).toEqual(['Tester']);
      expect(pkg.id).not.toBe('');
      expect(pkg.language).toBe('en-US');
      // 2 standard rounds + final
      expect(pkg.rounds).toHaveLength(3);
      expect(pkg.rounds[0]!.name).toBe('Round 1');
      expect(pkg.rounds[0]!.themes).toHaveLength(3);
      expect(pkg.rounds[0]!.themes[0]!.questions).toHaveLength(4);
      // classic price progression: 100 × question № × round №
      expect(pkg.rounds[0]!.themes[0]!.questions.map((q) => q.price)).toEqual([100, 200, 300, 400]);
      expect(pkg.rounds[1]!.themes[0]!.questions.map((q) => q.price)).toEqual([200, 400, 600, 800]);
      expect(pkg.rounds[2]!.type).toBe(RoundTypes.Final);
      expect(pkg.rounds[2]!.themes).toHaveLength(1);
      // question skeletons carry a content parameter
      expect(pkg.rounds[0]!.themes[0]!.questions[0]!.parameters.has('question')).toBe(true);
      await doc.container?.close();
    });
  });

  it('localizes round names in russian', async () => {
    await withTempDir(async (dir) => {
      const file = join(dir, 'quiz.siq');
      const result = await run(
        ['new', file, '--name', 'Тест', '--author', 'Автор', '--lang', 'ru'],
        {},
      );
      expect(result.code).toBe(0);

      const doc = await openDocument(await openAsBlob(file));
      expect(doc.package.rounds[0]!.name).toBe('1-й раунд');
      expect(doc.package.rounds.at(-1)!.name).toBe('Финал');
      expect(doc.package.language).toBe('ru-RU');
      await doc.container?.close();
    });
  });

  it('creates an empty package with --template empty', async () => {
    await withTempDir(async (dir) => {
      const file = join(dir, 'empty.siq');
      const result = await run([
        'new',
        file,
        '--name',
        'Empty',
        '--author',
        'Tester',
        '--template',
        'empty',
      ]);
      expect(result.code).toBe(0);

      const doc = await openDocument(await openAsBlob(file));
      expect(doc.package.rounds).toHaveLength(0);
      await doc.container?.close();
    });
  });

  it('refuses to overwrite without --force', async () => {
    await withTempDir(async (dir) => {
      const file = join(dir, 'quiz.siq');
      const args = ['new', file, '--name', 'A', '--author', 'B', '--template', 'empty'];

      expect((await run(args)).code).toBe(0);

      const second = await run(args);
      expect(second.code).toBe(1);
      expect(second.stderr).toContain('already exists');

      expect((await run([...args, '--force'])).code).toBe(0);
    });
  });

  it('rejects a non-numeric --rounds with a usage error', async () => {
    await withTempDir(async (dir) => {
      const result = await run([
        'new',
        join(dir, 'x.siq'),
        '--name',
        'A',
        '--author',
        'B',
        '--rounds',
        'lots',
      ]);
      expect(result.code).toBe(2);
    });
  });

  it('requires --name and --author', async () => {
    await withTempDir(async (dir) => {
      const result = await run(['new', join(dir, 'x.siq')]);
      expect(result.code).toBe(2);
    });
  });
});
