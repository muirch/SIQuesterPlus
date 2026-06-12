// @vitest-environment node
// (node, not jsdom: the zip writer streams Blobs, and jsdom's Blob lacks
// stream(); Node's Blob is the real thing and the store works fine without DOM)
/**
 * The M4 acceptance-gate test: optimizing a package with oversized media
 * through the web orchestrator + store reduces the saved package size, renames
 * and rewrites references, and clears every quality validation error.
 *
 * The executors are backed by NATIVE ffmpeg with exactly the argument ladders
 * the browser uses (shared core plans) — only the wasm transport differs, and
 * that is exercised manually in the browser. Mirrors the CLI's
 * mediaOptimize.test.ts, including its lavfi media generators.
 */
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

import {
  addFile,
  createContentItem,
  createDocument,
  createQuestion,
  createRound,
  createTheme,
  FFMPEG_OPTIMIZE_PLANS,
  listFiles,
  mediaFileSize,
  openDocument,
  saveDocumentToBlob,
  validatePackage,
  type ImageLadderStep,
  type SiqDocument,
} from '@siquesterplus/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { runOptimization, type OptimizeExecutors } from '../src/media/optimize.js';
import { clearAutosave } from '../src/siq/autosave.js';
import { useEditor } from '../src/state/store.js';
import type { TranscodeFn } from '../src/media/trim.js';

const execFileAsync = promisify(execFile);
const FFMPEG = process.env.SIQ_FFMPEG ?? 'ffmpeg';

async function ffmpegOk(): Promise<boolean> {
  try {
    await execFileAsync(FFMPEG, ['-version']);
    return true;
  } catch {
    return false;
  }
}

const available = await ffmpegOk();

async function runFfmpeg(args: string[]): Promise<void> {
  await execFileAsync(FFMPEG, ['-hide_banner', '-nostdin', '-y', ...args], {
    maxBuffer: 16 * 1024 * 1024,
  });
}

/** Native-ffmpeg executors running the same args the browser would. */
function nativeExecutors(dir: string): OptimizeExecutors {
  let counter = 0;

  const transcodeAV: TranscodeFn = async (input, inputExt, args, outputExt) => {
    counter += 1;
    const inPath = join(dir, `in-${String(counter)}${inputExt === '' ? '.bin' : inputExt}`);
    const outPath = join(dir, `out-${String(counter)}${outputExt}`);
    await writeFile(inPath, new Uint8Array(await input.arrayBuffer()));
    await runFfmpeg(['-i', inPath, ...args, outPath]);
    return new Blob([await readFile(outPath)]);
  };

  return {
    transcodeAV,
    // the canvas path mirrors the generated Images attempts; here we run those
    // exact attempts through ffmpeg, like the CLI does
    compressImage: async (input: Blob, _ladder: readonly ImageLadderStep[], maxBytes: number) => {
      const plan = FFMPEG_OPTIMIZE_PLANS.Images;
      if (plan === undefined) return null;

      for (const attempt of plan.attempts) {
        const blob = await transcodeAV(input, '.png', attempt, plan.ext);
        if (blob.size <= maxBytes) return blob;
      }
      return null;
    },
  };
}

/** A quality-controlled package referencing an oversized image and audio file. */
function buildDoc(): SiqDocument {
  const doc = createDocument('Optimize me', 'Tester');
  const round = createRound('R1');
  const theme = createTheme('T1');
  const question = createQuestion(100);

  const image = createContentItem('image', 'noise.png');
  image.isRef = true;
  const audio = createContentItem('audio', 'big.wav');
  audio.isRef = true;

  question.parameters.set('question', {
    type: 'content',
    isRef: false,
    simpleValue: '',
    contentValue: [image, audio],
  });
  question.right = ['answer'];

  theme.questions.push(question);
  round.themes.push(theme);
  doc.package.rounds.push(round);
  doc.package.hasQualityControl = true;
  return doc;
}

describe.skipIf(!available)('optimize package (integration, native ffmpeg)', () => {
  let dir: string;

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'siq-web-optimize-'));
    // incompressible noise PNG > 1 MB and a 70 s PCM WAV > 5 MB — the same
    // generators as the CLI integration test
    await runFfmpeg([
      '-f',
      'lavfi',
      '-i',
      'nullsrc=s=1400x1400',
      '-vf',
      'geq=random(1)*255:128:128',
      '-frames:v',
      '1',
      join(dir, 'noise.png'),
    ]);
    await runFfmpeg([
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=440:duration=70',
      '-c:a',
      'pcm_s16le',
      join(dir, 'big.wav'),
    ]);
  }, 60_000);

  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it(
    'reduces the saved package size and clears every quality error',
    { timeout: 120_000 },
    async () => {
      const doc = buildDoc();
      // in-memory blobs: the autosave layer structured-clones overlay files,
      // which file-backed blobs (openAsBlob) do not support under fake-indexeddb
      addFile(doc, 'Images', 'noise.png', new Blob([await readFile(join(dir, 'noise.png'))]));
      addFile(doc, 'Audio', 'big.wav', new Blob([await readFile(join(dir, 'big.wav'))]));

      await clearAutosave();
      await useEditor
        .getState()
        .loadDocument(doc, 'optimize.siq', { sourceBlob: null, handle: null, dirty: true });
      const storeDoc = useEditor.getState().doc;
      expect(storeDoc).not.toBeNull();
      if (storeDoc === null) return;

      const before = await saveDocumentToBlob(storeDoc);
      // sanity: the unoptimized package violates the quality rules
      expect(validatePackage(storeDoc).filter((issue) => issue.severity === 'error')).not.toEqual(
        [],
      );

      const report = await runOptimization(storeDoc, nativeExecutors(dir));
      expect(report.failed).toEqual([]);
      expect(report.converted).toHaveLength(2);

      useEditor.getState().replaceMediaFiles(report.replacements);
      const optimizedDoc = useEditor.getState().doc;
      expect(optimizedDoc).not.toBeNull();
      if (optimizedDoc === null) return;

      const after = await saveDocumentToBlob(optimizedDoc);

      // the M4 gate, literally: optimizing reduces the package size…
      expect(after.size).toBeLessThan(before.size);

      // …and the package stays valid with the references rewritten
      // (audio targets mp3 in the web plans, ADR-018)
      const reopened = await openDocument(after);
      expect(listFiles(reopened, 'Images')).toEqual(['noise.webp']);
      expect(listFiles(reopened, 'Audio')).toEqual(['big.mp3']);

      const webpSize = mediaFileSize(reopened, 'Images', 'noise.webp');
      const mp3Size = mediaFileSize(reopened, 'Audio', 'big.mp3');
      expect(webpSize).toBeDefined();
      expect(mp3Size).toBeDefined();
      expect(webpSize ?? Infinity).toBeLessThanOrEqual(1024 * 1024);
      expect(mp3Size ?? Infinity).toBeLessThanOrEqual(5 * 1024 * 1024);

      const items =
        reopened.package.rounds[0]?.themes[0]?.questions[0]?.parameters.get(
          'question',
        )?.contentValue;
      expect(items?.map((item) => item.value)).toEqual(['noise.webp', 'big.mp3']);

      expect(validatePackage(reopened).filter((issue) => issue.severity === 'error')).toEqual([]);
      await reopened.container?.close();
    },
  );
});
