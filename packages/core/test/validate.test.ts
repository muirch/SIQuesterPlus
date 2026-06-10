import { describe, expect, it } from 'vitest';

import { addFile, createDocument, openDocument, removeFile } from '../src/document/document.js';
import { createQuestion, createRound, createTheme } from '../src/model/factory.js';
import { packageStats } from '../src/stats.js';
import { validatePackage } from '../src/validate.js';
import { readFixtureBlob } from './helpers.js';

function codes(issues: { code: string }[]): string[] {
  return [...new Set(issues.map((issue) => issue.code))];
}

describe('validatePackage', () => {
  it('reports no errors for the golden fixture', async () => {
    const doc = await openDocument(await readFixtureBlob('SIGameTestNew.siq'));
    const errors = validatePackage(doc).filter((issue) => issue.severity === 'error');

    expect(errors).toEqual([]);
  });

  it('finds broken media references including the logo', async () => {
    const doc = await openDocument(await readFixtureBlob('SIGameTestNew.siq'));
    removeFile(doc, 'Images', 'sigame_-_ava_2019.png'); // the package logo

    const issues = validatePackage(doc);
    const broken = issues.filter((issue) => issue.code === 'broken-media-ref');

    expect(broken.length).toBeGreaterThan(0);
    expect(broken.some((issue) => issue.path === 'logo')).toBe(true);
    expect(broken.every((issue) => issue.severity === 'error')).toBe(true);
  });

  it('warns about orphaned media files', () => {
    const doc = createDocument('p', 'a');
    addFile(doc, 'Audio', 'unused.mp3', new Uint8Array([1]));

    const issues = validatePackage(doc);
    expect(issues).toContainEqual(
      expect.objectContaining({ code: 'orphaned-media', path: 'Audio/unused.mp3' }),
    );
  });

  it('warns about questions without answers or content', () => {
    const doc = createDocument('p', 'a');
    const round = createRound('r');
    const theme = createTheme('t');
    theme.questions.push(createQuestion(100)); // right: [''], no params
    round.themes.push(theme);
    doc.package.rounds.push(round);

    const issueCodes = codes(validatePackage(doc));
    expect(issueCodes).toContain('no-right-answer');
    expect(issueCodes).toContain('no-question-content');
  });

  it('skips structural warnings for explicitly empty questions (price -1)', () => {
    const doc = createDocument('p', 'a');
    const round = createRound('r');
    const theme = createTheme('t');
    theme.questions.push(createQuestion(-1));
    round.themes.push(theme);
    doc.package.rounds.push(round);

    const issueCodes = codes(validatePackage(doc));
    expect(issueCodes).not.toContain('no-right-answer');
    expect(issueCodes).not.toContain('no-question-content');
  });

  it('warns when server limits are exceeded', () => {
    const doc = createDocument('p', 'a');
    const round = createRound('r');
    const theme = createTheme('t');

    for (let i = 0; i < 31; i++) {
      const q = createQuestion(100 * i);
      q.right = ['answer'];
      q.parameters.set('question', {
        type: 'content',
        isRef: false,
        simpleValue: '',
        contentValue: [],
      });
      theme.questions.push(q);
    }

    round.themes.push(theme);
    doc.package.rounds.push(round);

    expect(codes(validatePackage(doc))).toContain('limit-questions');
  });

  it('enforces quality rules only when the marker is set', () => {
    const doc = createDocument('p', 'a');
    addFile(doc, 'Audio', 'huge.wav', new Uint8Array([1])); // .wav not whitelisted

    expect(codes(validatePackage(doc))).not.toContain('quality-extension');

    doc.package.hasQualityControl = true;
    const issues = validatePackage(doc);
    expect(issues).toContainEqual(
      expect.objectContaining({ code: 'quality-extension', severity: 'error' }),
    );
  });

  it('flags oversized files in quality-controlled packages', () => {
    const doc = createDocument('p', 'a');
    doc.package.hasQualityControl = true;
    addFile(doc, 'Images', 'big.png', new Uint8Array(1024 * 1024 + 1));

    expect(codes(validatePackage(doc))).toContain('quality-file-size');
  });

  it('warns about an empty package name', () => {
    const doc = createDocument('', 'a');
    expect(codes(validatePackage(doc))).toContain('empty-package-name');
  });
});

describe('packageStats', () => {
  it('counts structure, question types, media and hashes (golden fixture)', async () => {
    const doc = await openDocument(await readFixtureBlob('SIGameTestNew.siq'));
    const stats = packageStats(doc);

    expect(stats.roundCount).toBe(doc.package.rounds.length);
    expect(stats.themeCount).toBeGreaterThan(0);
    expect(stats.questionCount).toBeGreaterThan(10);
    expect(stats.questionsByType.stake).toBeGreaterThanOrEqual(1);
    expect(stats.questionsByType['']).toBeGreaterThanOrEqual(1);

    expect(stats.media.Images.fileCount).toBe(7);
    expect(stats.media.Audio.fileCount).toBe(1);
    expect(stats.media.Audio.totalBytes).toBe(52079);
    // the fixture carries no <files> hashes
    expect(stats.media.Images.hashedCount).toBe(0);

    const total = Object.values(stats.questionsByType).reduce((a, b) => a + b, 0);
    expect(total).toBe(stats.questionCount);
  });
});
