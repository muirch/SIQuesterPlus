import { describe, expect, it } from 'vitest';

import { addFile, createDocument } from '../src/document/document.js';
import {
  pickReplacementName,
  replacementName,
  updateMediaReferences,
} from '../src/document/mediaRefs.js';
import {
  createContentItem,
  createQuestion,
  createRound,
  createTheme,
} from '../src/model/factory.js';
import type { ContentItem, Question, SiqPackage, StepParameter } from '../src/model/types.js';

function refItem(type: string, value: string): ContentItem {
  const item = createContentItem(type, value);
  item.isRef = true;
  return item;
}

function contentParameter(items: ContentItem[]): StepParameter {
  return { type: 'content', isRef: false, simpleValue: '', contentValue: items };
}

function packageWithQuestion(question: Question): SiqPackage {
  const doc = createDocument('p', 'a');
  const round = createRound('r');
  const theme = createTheme('t');
  theme.questions.push(question);
  round.themes.push(theme);
  doc.package.rounds.push(round);
  return doc.package;
}

describe('updateMediaReferences', () => {
  it('rewrites matching content items in question parameters', () => {
    const question = createQuestion(100);
    question.parameters.set(
      'question',
      contentParameter([refItem('image', 'old.png'), refItem('image', 'other.png')]),
    );
    const pkg = packageWithQuestion(question);

    updateMediaReferences(pkg, 'Images', 'old.png', 'new.webp');

    const items = question.parameters.get('question')?.contentValue ?? [];
    expect(items.map((i) => i.value)).toEqual(['new.webp', 'other.png']);
  });

  it('rewrites items nested in group parameters and script steps', () => {
    const question = createQuestion(100);
    question.parameters.set('group', {
      type: 'group',
      isRef: false,
      simpleValue: '',
      groupValue: new Map([['inner', contentParameter([refItem('audio', 'song.wav')])]]),
    });
    question.script = {
      steps: [
        {
          type: 'showContent',
          parameters: new Map([['content', contentParameter([refItem('audio', 'song.wav')])]]),
        },
      ],
    };
    const pkg = packageWithQuestion(question);

    updateMediaReferences(pkg, 'Audio', 'song.wav', 'song.opus');

    expect(
      question.parameters.get('group')?.groupValue?.get('inner')?.contentValue?.[0]?.value,
    ).toBe('song.opus');
    expect(question.script.steps[0]?.parameters.get('content')?.contentValue?.[0]?.value).toBe(
      'song.opus',
    );
  });

  it('leaves inline items, other types and other collections untouched', () => {
    const inline = createContentItem('text', 'old.png'); // not a ref
    const wrongType = refItem('video', 'old.png'); // a Video ref, not Images
    const question = createQuestion(100);
    question.parameters.set('question', contentParameter([inline, wrongType]));
    const pkg = packageWithQuestion(question);

    updateMediaReferences(pkg, 'Images', 'old.png', 'new.webp');

    expect(inline.value).toBe('old.png');
    expect(wrongType.value).toBe('old.png');
  });

  it('rewrites the package logo with and without the @ prefix (Images only)', () => {
    const pkg = packageWithQuestion(createQuestion(100));

    pkg.logo = '@logo.png';
    updateMediaReferences(pkg, 'Images', 'logo.png', 'logo.webp');
    expect(pkg.logo).toBe('@logo.webp');

    pkg.logo = 'logo.webp';
    updateMediaReferences(pkg, 'Images', 'logo.webp', 'logo.avif');
    expect(pkg.logo).toBe('logo.avif');

    pkg.logo = '@logo.avif';
    updateMediaReferences(pkg, 'Audio', 'logo.avif', 'nope.opus');
    expect(pkg.logo).toBe('@logo.avif');
  });
});

describe('pickReplacementName', () => {
  it('swaps the extension', () => {
    expect(pickReplacementName('photo.png', '.webp', () => false)).toBe('photo.webp');
  });

  it('returns the name unchanged when the extension already matches', () => {
    // even when the name is reported taken (it is its own file)
    expect(pickReplacementName('photo.webp', '.webp', () => true)).toBe('photo.webp');
  });

  it('appends an extension to extension-less names', () => {
    expect(pickReplacementName('photo', '.webp', () => false)).toBe('photo.webp');
  });

  it('walks -1/-2 suffixes past taken candidates', () => {
    const taken = new Set(['photo.webp', 'photo-1.webp']);
    expect(pickReplacementName('photo.png', '.webp', (c) => taken.has(c))).toBe('photo-2.webp');
  });
});

describe('replacementName', () => {
  it('avoids files that exist in the document', () => {
    const doc = createDocument('p', 'a');
    addFile(doc, 'Images', 'photo.webp', new Uint8Array([1]));

    expect(replacementName(doc, 'Images', 'photo.png', '.webp')).toBe('photo-1.webp');
    expect(replacementName(doc, 'Images', 'fresh.png', '.webp')).toBe('fresh.webp');
  });
});
