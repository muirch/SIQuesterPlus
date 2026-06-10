/**
 * Gate 3: v4 → v5 upgrade of SIGameTest.siq per docs/siq-format.md §5
 * (Question.cs:303-441, SIDocument.Upgrade), including the Texts/ merge.
 */

import { describe, expect, it } from 'vitest';

import { mergeTextsIntoGlobal } from '../src/upgrade/upgradePackage.js';
import { readContentXml } from '../src/xml/readContentXml.js';
import { readAuthorsXml, readSourcesXml } from '../src/xml/readTextsXml.js';
import type { Question, SiqPackage } from '../src/model/types.js';
import { extractZipEntry, readFixture } from './helpers.js';

async function loadV4Upgraded(): Promise<SiqPackage> {
  const xml = await extractZipEntry(await readFixture('SIGameTest.siq'), 'content.xml');
  return readContentXml(xml).package;
}

function questions(pkg: SiqPackage, themeIndex: number): Question[] {
  const theme = pkg.rounds[0]?.themes[themeIndex];
  if (theme === undefined) throw new Error('theme missing');
  return theme.questions;
}

describe('v4→v5 upgrade: SIGameTest.siq', () => {
  it('bumps the version and keeps the structure', async () => {
    const pkg = await loadV4Upgraded();

    expect(pkg.version).toBe(5);
    expect(pkg.rounds.map((r) => r.type)).toEqual(['standart', 'final']);
    expect(pkg.rounds[0]?.themes.map((t) => t.name)).toEqual([
      'Вопросы разных типов',
      'Контент вопросов',
    ]);
  });

  it('converts a plain scenario into a question content param', async () => {
    const q = questions(await loadV4Upgraded(), 0)[0]!;

    expect(q.typeName).toBe(''); // simple → default
    expect([...q.parameters.keys()]).toEqual(['question']);

    const content = q.parameters.get('question')?.contentValue;
    expect(content).toEqual([
      {
        type: 'text',
        value: 'Это текст вопроса',
        isRef: false,
        durationSeconds: 0,
        waitForFinish: true,
      },
    ]);
  });

  it('renames auction → stake and sponsored → noRisk', async () => {
    const qs = questions(await loadV4Upgraded(), 0);

    expect(qs[1]?.typeName).toBe('stake');
    expect(qs[1]?.right).toHaveLength(2);
    expect(qs[1]?.wrong).toHaveLength(1);
    expect(qs[7]?.typeName).toBe('noRisk');
  });

  it('maps bagcat to the secret types with theme/price/selectionMode params', async () => {
    const qs = questions(await loadV4Upgraded(), 0);

    // knows=after, self=false → secret / exceptCurrent
    const secret = qs[2]!;
    expect(secret.typeName).toBe('secret');
    expect([...secret.parameters.keys()]).toEqual(['theme', 'price', 'selectionMode', 'question']);
    expect(secret.parameters.get('theme')?.simpleValue).toBe('Новая тема');
    expect(secret.parameters.get('price')?.numberSetValue).toEqual({
      minimum: 2000,
      maximum: 2000,
      step: 0,
    });
    expect(secret.parameters.get('selectionMode')?.simpleValue).toBe('exceptCurrent');

    // legacy "[100;1000]/200" cost syntax, self=true → any
    expect(qs[4]?.parameters.get('price')?.numberSetValue).toEqual({
      minimum: 100,
      maximum: 1000,
      step: 200,
    });
    expect(qs[4]?.parameters.get('selectionMode')?.simpleValue).toBe('any');

    // "[100;500]" without a step → step = max - min; knows=before → secretPublicPrice
    expect(qs[5]?.typeName).toBe('secretPublicPrice');
    expect(qs[5]?.parameters.get('price')?.numberSetValue).toEqual({
      minimum: 100,
      maximum: 500,
      step: 400,
    });

    // knows=never → secretNoQuestion with price + selectionMode only, no content
    const noQuestion = qs[6]!;
    expect(noQuestion.typeName).toBe('secretNoQuestion');
    expect([...noQuestion.parameters.keys()]).toEqual(['price', 'selectionMode']);
    expect(noQuestion.parameters.get('price')?.numberSetValue).toEqual({
      minimum: 700,
      maximum: 700,
      step: 0,
    });
  });

  it('resets an empty question (price -1) without adding params', async () => {
    const empty = questions(await loadV4Upgraded(), 0)[8]!;

    expect(empty.price).toBe(-1);
    expect(empty.typeName).toBe('');
    expect(empty.parameters.size).toBe(0);
    expect(empty.right).toEqual([]);
  });

  it('keeps unknown custom types and converts their scenario', async () => {
    const custom = questions(await loadV4Upgraded(), 0)[9]!;

    expect(custom.typeName).toBe('custom');
    expect(custom.parameters.get('question')?.contentValue).toHaveLength(1);
  });

  it('maps atom types: say → replic text, voice → background audio, @ → isRef', async () => {
    const qs = questions(await loadV4Upgraded(), 1);

    // say → text with replic placement; time=8 → duration + waitForFinish
    const say = qs[1]!.parameters.get('question')?.contentValue;
    expect(say?.[0]).toMatchObject({ type: 'text', placement: 'replic' });
    expect(say?.[1]).toMatchObject({ durationSeconds: 8, waitForFinish: true });

    // image @ref → isRef with the @ stripped; default screen placement not stored
    const image = qs[2]!.parameters.get('question')?.contentValue?.[0];
    expect(image).toEqual({
      type: 'image',
      value: 'sample-boat-400x300.png',
      isRef: true,
      durationSeconds: 0,
      waitForFinish: true,
    });

    // voice → audio; background placement is the audio default → not stored
    const audio = qs[3]!.parameters.get('question')?.contentValue?.[0];
    expect(audio).toMatchObject({ type: 'audio', value: 'sample-3s.mp3', isRef: true });
    expect(audio?.placement).toBeUndefined();

    // time=-1 → waitForFinish=false, duration 0
    const noWait = qs[5]!.parameters.get('question')?.contentValue?.[0];
    expect(noWait).toMatchObject({ durationSeconds: 0, waitForFinish: false });

    // external link (no @) stays a plain value
    const external = qs[7]!.parameters.get('question')?.contentValue?.[0];
    expect(external).toMatchObject({
      isRef: false,
      value: 'https://vladimirkhil.com/images/svoyak-soft.jpg',
    });

    // html atom with time → html item with duration
    const html = qs[11]!.parameters.get('question')?.contentValue?.[0];
    expect(html).toMatchObject({ type: 'html', durationSeconds: 35, waitForFinish: true });
  });

  it('splits question/answer content at the marker atom', async () => {
    const marked = questions(await loadV4Upgraded(), 1)[8]!;

    expect([...marked.parameters.keys()]).toEqual(['question', 'answer']);
    expect(marked.parameters.get('question')?.contentValue?.[0]?.type).toBe('text');
    expect(marked.parameters.get('answer')?.contentValue).toEqual([
      {
        type: 'image',
        value: 'sample-boat-400x300.png',
        isRef: true,
        durationSeconds: 0,
        waitForFinish: true,
      },
    ]);
  });

  it('ignores markers after the first and omits an empty answer part', () => {
    const xml =
      '<?xml version="1.0" encoding="utf-8"?><package name="p" version="4"><rounds><round name="r">' +
      '<themes><theme name="t"><questions>' +
      '<question price="1"><scenario><atom>q</atom><atom type="marker"></atom>' +
      '<atom>a1</atom><atom type="marker"></atom><atom>a2</atom></scenario>' +
      '<right><answer>x</answer></right></question>' +
      '<question price="2"><scenario><atom>q</atom><atom type="marker"></atom></scenario>' +
      '<right><answer>x</answer></right></question>' +
      '</questions></theme></themes></round></rounds></package>';

    const { package: pkg } = readContentXml(xml);
    const [first, second] = pkg.rounds[0]!.themes[0]!.questions;

    expect(first!.parameters.get('answer')?.contentValue?.map((i) => i.value)).toEqual([
      'a1',
      'a2',
    ]);
    expect(second!.parameters.has('answer')).toBe(false);
  });
});

describe('Texts/ merge (SIDocument.Upgrade)', () => {
  it('merges legacy authors and sources into <global>', () => {
    const { package: pkg } = readContentXml(
      '<?xml version="1.0" encoding="utf-8"?><package name="p" version="4" />',
    );

    const authors = readAuthorsXml(
      '<?xml version="1.0" encoding="utf-8"?><Authors><Author id="a1"><Name>Иван</Name>' +
        '<Surname>Петров</Surname></Author></Authors>',
    );
    const sources = readSourcesXml(
      '<?xml version="1.0" encoding="utf-8"?><Sources><Source id="s1"><Title>Книга</Title>' +
        '<Year>2001</Year></Source></Sources>',
    );

    mergeTextsIntoGlobal(pkg, authors, sources);

    expect(pkg.global.authors).toEqual([
      { id: 'a1', name: 'Иван', secondName: '', surname: 'Петров', country: '', city: '' },
    ]);
    expect(pkg.global.sources).toEqual([
      { id: 's1', author: '', title: 'Книга', year: 2001, publish: '', city: '' },
    ]);
  });
});
