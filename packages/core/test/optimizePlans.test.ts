import { describe, expect, it } from 'vitest';

import { addFile, createDocument } from '../src/document/document.js';
import {
  FFMPEG_OPTIMIZE_PLANS,
  IMAGE_OPTIMIZE_LADDER,
  needsMediaOptimization,
  qualityMaxBytes,
} from '../src/document/optimizePlans.js';

// The ladders below are a behavior freeze: they must match the arguments the
// CLI has shipped since M2 (`siq media optimize`), byte for byte. Changing the
// policy is allowed, but it must be a deliberate decision — not drift from a
// refactor of where the table lives.
describe('FFMPEG_OPTIMIZE_PLANS (freeze)', () => {
  it('generates the original Images attempts from the ladder', () => {
    expect(FFMPEG_OPTIMIZE_PLANS.Images?.ext).toBe('.webp');
    expect(FFMPEG_OPTIMIZE_PLANS.Images?.attempts).toEqual([
      ['-vf', 'scale=min(1600\\,iw):-2', '-quality', '80'],
      ['-vf', 'scale=min(1600\\,iw):-2', '-quality', '60'],
      ['-vf', 'scale=min(1280\\,iw):-2', '-quality', '45'],
      ['-vf', 'scale=min(800\\,iw):-2', '-quality', '30'],
    ]);
  });

  it('keeps the original Audio attempts', () => {
    expect(FFMPEG_OPTIMIZE_PLANS.Audio?.ext).toBe('.opus');
    expect(FFMPEG_OPTIMIZE_PLANS.Audio?.attempts).toEqual([
      ['-c:a', 'libopus', '-b:a', '96k'],
      ['-c:a', 'libopus', '-b:a', '64k'],
      ['-c:a', 'libopus', '-b:a', '32k'],
    ]);
  });

  it('keeps the original Video attempts', () => {
    expect(FFMPEG_OPTIMIZE_PLANS.Video?.ext).toBe('.mp4');
    expect(FFMPEG_OPTIMIZE_PLANS.Video?.attempts).toEqual([
      // prettier-ignore
      ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28', '-vf', 'scale=min(1280\\,iw):-2', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart'],
      // prettier-ignore
      ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '33', '-vf', 'scale=min(960\\,iw):-2', '-c:a', 'aac', '-b:a', '64k', '-movflags', '+faststart'],
      // prettier-ignore
      ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '38', '-vf', 'scale=min(640\\,iw):-2', '-c:a', 'aac', '-b:a', '48k', '-movflags', '+faststart'],
    ]);
  });

  it('has no plan for Html', () => {
    expect(FFMPEG_OPTIMIZE_PLANS.Html).toBeUndefined();
    expect(IMAGE_OPTIMIZE_LADDER).toHaveLength(4);
  });
});

describe('qualityMaxBytes', () => {
  it('converts the per-collection MB caps', () => {
    expect(qualityMaxBytes('Images')).toBe(1024 * 1024);
    expect(qualityMaxBytes('Audio')).toBe(5 * 1024 * 1024);
    expect(qualityMaxBytes('Video')).toBe(10 * 1024 * 1024);
  });
});

describe('needsMediaOptimization', () => {
  it('skips files that fit the cap with a whitelisted extension', () => {
    const doc = createDocument('p', 'a');
    addFile(doc, 'Images', 'small.png', new Uint8Array(1000));

    expect(needsMediaOptimization(doc, 'Images', 'small.png')).toBe(false);
  });

  it('flags files over the size cap', () => {
    const doc = createDocument('p', 'a');
    addFile(doc, 'Images', 'big.png', new Uint8Array(1_100_000));

    expect(needsMediaOptimization(doc, 'Images', 'big.png')).toBe(true);
  });

  it('flags in-cap files with a non-whitelisted extension', () => {
    const doc = createDocument('p', 'a');
    addFile(doc, 'Images', 'legacy.bmp', new Uint8Array(1000));
    addFile(doc, 'Audio', 'sound.wav', new Uint8Array(1000));

    expect(needsMediaOptimization(doc, 'Images', 'legacy.bmp')).toBe(true);
    expect(needsMediaOptimization(doc, 'Audio', 'sound.wav')).toBe(true);
  });

  it('skips zero-byte and missing files', () => {
    const doc = createDocument('p', 'a');
    addFile(doc, 'Images', 'empty.bmp', new Uint8Array(0));

    expect(needsMediaOptimization(doc, 'Images', 'empty.bmp')).toBe(false);
    expect(needsMediaOptimization(doc, 'Images', 'missing.bmp')).toBe(false);
  });

  it('never flags Html (no transcode plan)', () => {
    const doc = createDocument('p', 'a');
    addFile(doc, 'Html', 'huge.htm', new Uint8Array(11 * 1024 * 1024));

    expect(needsMediaOptimization(doc, 'Html', 'huge.htm')).toBe(false);
  });
});
