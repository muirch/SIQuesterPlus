import { openAsBlob } from 'node:fs';
import { join } from 'node:path';

import {
  addFile,
  createContentItem,
  createDocument,
  createQuestion,
  createRound,
  createTheme,
  listFiles,
  mediaFileSize,
  openDocument,
  saveDocument,
  type SiqDocument,
} from '@siquesterplus/core';
import { describe, expect, it } from 'vitest';

import { fileWritable } from '../src/lib/files.js';
import { ffmpegAvailable, ffmpegBinary, runFfmpeg } from '../src/lib/ffmpeg.js';
import { fixturePath, run, withTempDir } from './helpers.js';

const FFMPEG = ffmpegBinary(process.env);
const ffmpegOk = await ffmpegAvailable(FFMPEG);

/** A package with one question referencing an image and an audio file. */
function buildDoc(): { doc: SiqDocument; setRefs: (image: string, audio: string) => void } {
  const doc = createDocument('Optimize me', 'Tester');
  const round = createRound('R1');
  const theme = createTheme('T1');
  const question = createQuestion(100);

  const image = createContentItem('image', '');
  image.isRef = true;
  const audio = createContentItem('audio', '');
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

  return {
    doc,
    setRefs(imageName, audioName) {
      image.value = imageName;
      audio.value = audioName;
    },
  };
}

describe.skipIf(!ffmpegOk)('siq media optimize', () => {
  it('transcodes oversized media under the quality caps and rewrites refs', async () => {
    await withTempDir(async (dir) => {
      // incompressible noise PNG > 1 MB and a 70 s WAV > 5 MB
      const noisePng = join(dir, 'noise.png');
      const bigWav = join(dir, 'big.wav');
      await runFfmpeg(FFMPEG, [
        '-f',
        'lavfi',
        '-i',
        'nullsrc=s=1400x1400',
        '-vf',
        'geq=random(1)*255:128:128',
        '-frames:v',
        '1',
        noisePng,
      ]);
      await runFfmpeg(FFMPEG, [
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=440:duration=70',
        '-c:a',
        'pcm_s16le',
        bigWav,
      ]);

      const { doc, setRefs } = buildDoc();
      addFile(doc, 'Images', 'noise.png', await openAsBlob(noisePng));
      addFile(doc, 'Audio', 'big.wav', await openAsBlob(bigWav));
      setRefs('noise.png', 'big.wav');

      const source = join(dir, 'source.siq');
      await saveDocument(doc, fileWritable(source));

      const output = join(dir, 'optimized.siq');
      const result = await run(['media', 'optimize', source, '-o', output]);
      expect(result.stderr).toBe('');
      expect(result.code).toBe(0);
      expect(result.stdout).toContain('noise.png');
      expect(result.stdout).toContain('big.wav');

      const optimized = await openDocument(await openAsBlob(output));
      expect(listFiles(optimized, 'Images')).toEqual(['noise.webp']);
      expect(listFiles(optimized, 'Audio')).toEqual(['big.opus']);
      expect(mediaFileSize(optimized, 'Images', 'noise.webp')!).toBeLessThanOrEqual(1024 * 1024);
      expect(mediaFileSize(optimized, 'Audio', 'big.opus')!).toBeLessThanOrEqual(5 * 1024 * 1024);

      // references follow the renamed files
      const item =
        optimized.package.rounds[0]!.themes[0]!.questions[0]!.parameters.get(
          'question',
        )!.contentValue!;
      expect(item.map((entry) => entry.value)).toEqual(['noise.webp', 'big.opus']);
      await optimized.container?.close();

      // the optimized package satisfies quality validation
      const quality = await run(['validate', output, '--quality', '--json']);
      expect(quality.code).toBe(0);
    });
  });

  it('reports nothing to do on a package already within limits', async () => {
    await withTempDir(async (dir) => {
      const output = join(dir, 'copy.siq');
      const result = await run([
        'media',
        'optimize',
        fixturePath('SIGameTestNew.siq'),
        '-o',
        output,
      ]);
      expect(result.code).toBe(0);
      expect(result.stdout).toContain('already fit');

      // -o still produces the requested copy
      const doc = await openDocument(await openAsBlob(output));
      expect(doc.package.name).not.toBe('');
      await doc.container?.close();
    });
  });
});

describe('siq media optimize without ffmpeg', () => {
  it('exits 1 with a clear message when ffmpeg is missing', async () => {
    const result = await run(['media', 'optimize', fixturePath('test.siq')], {
      SIQ_LANG: 'en',
      SIQ_FFMPEG: '/nonexistent/ffmpeg',
    });
    expect(result.code).toBe(1);
    expect(result.stderr).toContain('ffmpeg');
  });
});
