import {
  addFile,
  createContentItem,
  createDocument,
  createQuestion,
  createRound,
  createTheme,
  listFiles,
  type SiqDocument,
} from '@siquesterplus/core';
import { describe, expect, it } from 'vitest';

import {
  runOptimization,
  scanOptimizeCandidates,
  type OptimizeExecutors,
  type OptimizeProgress,
} from '../src/media/optimize.js';
import type { TranscodeFn } from '../src/media/trim.js';

const MIB = 1024 * 1024;

function blobOfSize(bytes: number): Blob {
  return new Blob([new Uint8Array(bytes)]);
}

/** A doc with a question whose content references the given files. */
function docWithRefs(refs: { type: string; value: string }[]): SiqDocument {
  const doc = createDocument('Pack', 'A');
  const round = createRound('R');
  const theme = createTheme('T');
  const question = createQuestion(100);
  question.right = ['x'];
  question.parameters.set('question', {
    type: 'content',
    isRef: false,
    simpleValue: '',
    contentValue: refs.map(({ type, value }) => {
      const item = createContentItem(type, value);
      item.isRef = true;
      return item;
    }),
  });
  theme.questions.push(question);
  round.themes.push(theme);
  doc.package.rounds.push(round);
  return doc;
}

interface FakeExecutors extends OptimizeExecutors {
  avCalls: { name: string; args: readonly string[] }[];
  imageCalls: string[];
}

/** transcodeAV yields `avSizes` in call order; compressImage yields `imageSize`. */
function fakeExecutors(avSizes: number[], imageSize: number | null): FakeExecutors {
  const avCalls: { name: string; args: readonly string[] }[] = [];
  const imageCalls: string[] = [];
  const transcodeAV: TranscodeFn = (_input, inputExt, args) => {
    avCalls.push({ name: inputExt, args });
    return Promise.resolve(blobOfSize(avSizes[avCalls.length - 1] ?? 0));
  };
  return {
    avCalls,
    imageCalls,
    compressImage: (input: Blob) => {
      imageCalls.push(String(input.size));
      return Promise.resolve(imageSize === null ? null : blobOfSize(imageSize));
    },
    transcodeAV,
  };
}

describe('scanOptimizeCandidates', () => {
  it('applies the core skip predicate per collection', () => {
    const doc = createDocument('Pack', 'A');
    addFile(doc, 'Images', 'ok.png', new Uint8Array(1000)); // in cap, whitelisted
    addFile(doc, 'Images', 'big.png', new Uint8Array(1.1 * MIB)); // over cap
    addFile(doc, 'Audio', 'voice.wav', new Uint8Array(1000)); // wrong extension
    addFile(doc, 'Html', 'huge.htm', new Uint8Array(11 * MIB)); // no plan

    expect(scanOptimizeCandidates(doc)).toEqual([
      { collection: 'Images', name: 'big.png', size: Math.floor(1.1 * MIB), targetExt: '.webp' },
      { collection: 'Audio', name: 'voice.wav', size: 1000, targetExt: '.mp3' },
    ]);
  });
});

describe('runOptimization', () => {
  it('routes images to the canvas executor and audio down the ffmpeg ladder', async () => {
    const doc = docWithRefs([
      { type: 'image', value: 'big.png' },
      { type: 'audio', value: 'voice.wav' },
    ]);
    addFile(doc, 'Images', 'big.png', new Uint8Array(2 * MIB));
    addFile(doc, 'Audio', 'voice.wav', new Uint8Array(1000));

    // audio: first rung over the 5 MiB cap, second fits
    const executors = fakeExecutors([6 * MIB, 3 * MIB], 500_000);
    const report = await runOptimization(doc, executors);

    expect(executors.imageCalls).toHaveLength(1);
    expect(executors.avCalls).toHaveLength(2);
    expect(executors.avCalls[1]?.args).toEqual(['-vn', '-c:a', 'libmp3lame', '-b:a', '96k']);
    expect(report.failed).toEqual([]);
    expect(
      report.replacements.map(({ collection, oldName, newName }) => ({
        collection,
        oldName,
        newName,
      })),
    ).toEqual([
      { collection: 'Images', oldName: 'big.png', newName: 'big.webp' },
      { collection: 'Audio', oldName: 'voice.wav', newName: 'voice.mp3' },
    ]);
    expect(report.replacements.every((r) => r.data instanceof Blob)).toBe(true);
    expect(report.converted.map((c) => [c.before, c.after])).toEqual([
      [2 * MIB, 500_000],
      [1000, 3 * MIB],
    ]);
  });

  it('routes oversized GIFs through ffmpeg with the Images plan (animation survives)', async () => {
    const doc = docWithRefs([{ type: 'image', value: 'anim.gif' }]);
    addFile(doc, 'Images', 'anim.gif', new Uint8Array(2 * MIB));

    const executors = fakeExecutors([100_000], null);
    const report = await runOptimization(doc, executors);

    expect(executors.imageCalls).toEqual([]);
    expect(executors.avCalls).toHaveLength(1);
    expect(executors.avCalls[0]?.args).toEqual([
      '-vf',
      'scale=min(1600\\,iw):-2',
      '-quality',
      '80',
    ]);
    expect(report.replacements[0]?.newName).toBe('anim.webp');
  });

  it('keeps the original and reports cap failures', async () => {
    const doc = docWithRefs([{ type: 'image', value: 'big.png' }]);
    addFile(doc, 'Images', 'big.png', new Uint8Array(2 * MIB));

    const report = await runOptimization(doc, fakeExecutors([], null));

    expect(report.replacements).toEqual([]);
    expect(report.failed).toEqual([{ collection: 'Images', name: 'big.png', reason: 'cap' }]);
  });

  it('continues past executor errors and reports them', async () => {
    const doc = docWithRefs([
      { type: 'image', value: 'bad.png' },
      { type: 'image', value: 'good.png' },
    ]);
    addFile(doc, 'Images', 'bad.png', new Uint8Array(2 * MIB));
    addFile(doc, 'Images', 'good.png', new Uint8Array(2 * MIB));

    let call = 0;
    const executors: OptimizeExecutors = {
      transcodeAV: () => Promise.reject(new Error('unused')),
      compressImage: () => {
        call += 1;
        return call === 1 ? Promise.reject(new Error('boom')) : Promise.resolve(blobOfSize(1000));
      },
    };

    const report = await runOptimization(doc, executors);

    expect(report.failed).toEqual([
      { collection: 'Images', name: 'bad.png', reason: 'error', message: 'boom' },
    ]);
    expect(report.replacements.map((r) => r.oldName)).toEqual(['good.png']);
  });

  it('picks collision-free names across the planned batch', async () => {
    const doc = docWithRefs([
      { type: 'image', value: 'a.png' },
      { type: 'image', value: 'a.jpg' },
    ]);
    addFile(doc, 'Images', 'a.png', new Uint8Array(2 * MIB));
    addFile(doc, 'Images', 'a.jpg', new Uint8Array(2 * MIB));

    const executors = fakeExecutors([], 1000);
    const report = await runOptimization(doc, executors);

    expect(report.replacements.map((r) => r.newName)).toEqual(['a.webp', 'a-1.webp']);
  });

  it('reports per-file progress in candidate order', async () => {
    const doc = docWithRefs([
      { type: 'image', value: 'a.png' },
      { type: 'audio', value: 'b.wav' },
    ]);
    addFile(doc, 'Images', 'a.png', new Uint8Array(2 * MIB));
    addFile(doc, 'Audio', 'b.wav', new Uint8Array(1000));

    const seen: OptimizeProgress[] = [];
    await runOptimization(doc, fakeExecutors([1000], 1000), {
      onProgress: (p) => {
        seen.push(p);
      },
    });

    expect(seen[0]).toEqual({ index: 0, total: 2, collection: 'Images', name: 'a.png', ratio: 0 });
    expect(seen.at(-1)).toEqual({
      index: 1,
      total: 2,
      collection: 'Audio',
      name: 'b.wav',
      ratio: 1,
    });
  });

  it('throws AbortError between files when the signal fires', async () => {
    const doc = docWithRefs([
      { type: 'image', value: 'a.png' },
      { type: 'image', value: 'b.png' },
    ]);
    addFile(doc, 'Images', 'a.png', new Uint8Array(2 * MIB));
    addFile(doc, 'Images', 'b.png', new Uint8Array(2 * MIB));

    const controller = new AbortController();
    const executors: OptimizeExecutors = {
      transcodeAV: () => Promise.reject(new Error('unused')),
      compressImage: () => {
        controller.abort(); // fires after the first file started
        return Promise.resolve(blobOfSize(1000));
      },
    };

    await expect(
      runOptimization(doc, executors, { signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('never mutates the document', async () => {
    const doc = docWithRefs([{ type: 'image', value: 'big.png' }]);
    addFile(doc, 'Images', 'big.png', new Uint8Array(2 * MIB));
    const packageBefore = structuredClone(doc.package);

    await runOptimization(doc, fakeExecutors([], 1000));

    expect(doc.package).toEqual(packageBefore);
    expect(listFiles(doc, 'Images')).toEqual(['big.png']);
    expect(doc.fileHashes.size).toBe(0);
  });
});
