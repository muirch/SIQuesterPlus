/**
 * The media optimization policy shared by `siq media optimize` (native ffmpeg)
 * and the web editor (canvas + ffmpeg.wasm): per-collection target formats and
 * quality ladders that walk down until a file fits the quality-control caps
 * (Models/Quality.cs limits in model/limits.ts).
 */

import { QUALITY_FILE_EXTENSIONS, QUALITY_FILE_SIZE_MB } from '../model/limits.js';
import {
  getFileExtension,
  mediaFileSize,
  type MediaCollection,
  type SiqDocument,
} from './document.js';

/** One rung of the image quality ladder (`quality` is 0..1, canvas-style). */
export interface ImageLadderStep {
  maxWidth: number;
  quality: number;
}

/**
 * The image ladder. The ffmpeg attempts in FFMPEG_OPTIMIZE_PLANS.Images are
 * generated from these steps; the web editor's canvas encoder consumes them
 * directly (`quality * 100` is the libwebp scale).
 */
export const IMAGE_OPTIMIZE_LADDER: readonly ImageLadderStep[] = [
  { maxWidth: 1600, quality: 0.8 },
  { maxWidth: 1600, quality: 0.6 },
  { maxWidth: 1280, quality: 0.45 },
  { maxWidth: 800, quality: 0.3 },
];

/** Per-collection target extension and ffmpeg argument ladder. */
export interface OptimizePlan {
  ext: string;
  attempts: readonly (readonly string[])[];
}

function imageAttempt(step: ImageLadderStep): readonly string[] {
  // never upscale: scale=min(W,iw) caps the width, -2 keeps an even height
  return [
    '-vf',
    `scale=min(${String(step.maxWidth)}\\,iw):-2`,
    '-quality',
    String(Math.round(step.quality * 100)),
  ];
}

export const FFMPEG_OPTIMIZE_PLANS: Readonly<Partial<Record<MediaCollection, OptimizePlan>>> = {
  Images: {
    ext: '.webp',
    attempts: IMAGE_OPTIMIZE_LADDER.map(imageAttempt),
  },
  Audio: {
    ext: '.opus',
    attempts: [
      ['-c:a', 'libopus', '-b:a', '96k'],
      ['-c:a', 'libopus', '-b:a', '64k'],
      ['-c:a', 'libopus', '-b:a', '32k'],
    ],
  },
  Video: {
    ext: '.mp4',
    attempts: [
      [
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        '28',
        '-vf',
        'scale=min(1280\\,iw):-2',
        '-c:a',
        'aac',
        '-b:a',
        '96k',
        '-movflags',
        '+faststart',
      ],
      [
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        '33',
        '-vf',
        'scale=min(960\\,iw):-2',
        '-c:a',
        'aac',
        '-b:a',
        '64k',
        '-movflags',
        '+faststart',
      ],
      [
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        '38',
        '-vf',
        'scale=min(640\\,iw):-2',
        '-c:a',
        'aac',
        '-b:a',
        '48k',
        '-movflags',
        '+faststart',
      ],
    ],
  },
};

/** The quality-control size cap of a collection, in bytes. */
export function qualityMaxBytes(collection: MediaCollection): number {
  return QUALITY_FILE_SIZE_MB[collection] * 1024 * 1024;
}

/**
 * True when optimization should touch the file: it has a transcode plan and
 * either exceeds the collection's size cap or has a non-whitelisted extension.
 * Files of unknown or zero size are skipped.
 */
export function needsMediaOptimization(
  doc: SiqDocument,
  collection: MediaCollection,
  name: string,
): boolean {
  if (FFMPEG_OPTIMIZE_PLANS[collection] === undefined) {
    return false;
  }

  const size = mediaFileSize(doc, collection, name);

  if (size === undefined || size === 0) {
    return false;
  }

  return (
    size > qualityMaxBytes(collection) ||
    !QUALITY_FILE_EXTENSIONS[collection].includes(getFileExtension(name))
  );
}
