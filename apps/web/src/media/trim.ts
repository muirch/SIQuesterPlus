/**
 * Audio/video trim: cuts a [start, end] range while re-encoding to the
 * collection's target format down the quality ladder (the browser plans —
 * audio targets mp3, see plans.ts/ADR-018). Trimming never stream-copies
 * (`-c copy` cuts on keyframes) and seeks on the output side (`-ss` after
 * `-i`) for frame accuracy — package media is short, so decoding from zero
 * is cheap.
 */
import { qualityMaxBytes } from '@siquesterplus/core';

import { wasmPlanFor } from './plans.js';

export interface TrimRange {
  /** Seconds. */
  start: number;
  end: number;
}

export type TrimCollection = 'Audio' | 'Video';

/** Order and bound the range to the media duration. */
export function clampTrimRange(range: TrimRange, duration: number): TrimRange {
  const start = Math.min(Math.max(0, range.start), duration);
  const end = Math.min(Math.max(start, range.end), duration);
  return { start, end };
}

/** ffmpeg accepts fractional seconds; fixed precision keeps args stable. */
export function formatFfmpegTime(seconds: number): string {
  return seconds.toFixed(3);
}

/** The collection's ladder with the trim window prepended to every rung. */
export function buildTrimAttempts(
  collection: TrimCollection,
  range: TrimRange,
): { ext: string; attempts: readonly (readonly string[])[] } {
  const plan = wasmPlanFor(collection);

  if (plan === undefined) {
    throw new Error(`No transcode plan for ${collection}`);
  }

  const window = ['-ss', formatFfmpegTime(range.start), '-to', formatFfmpegTime(range.end)];
  return { ext: plan.ext, attempts: plan.attempts.map((attempt) => [...window, ...attempt]) };
}

export type TranscodeFn = (
  input: Blob,
  inputExt: string,
  args: readonly string[],
  outputExt: string,
  onProgress?: (ratio: number) => void,
) => Promise<Blob>;

export interface TrimResult {
  blob: Blob;
  /** Target extension, `'.opus'` / `'.mp4'`. */
  ext: string;
  /** False when even the lowest rung exceeds the quality cap. */
  fitsCap: boolean;
}

/**
 * Trims down the quality ladder until the result fits the collection's cap.
 * Unlike batch optimization, a trim must not fail outright: when nothing
 * fits, the first (highest-quality) result is returned with `fitsCap: false`.
 */
export async function trimMedia(
  transcodeAV: TranscodeFn,
  input: Blob,
  inputExt: string,
  collection: TrimCollection,
  range: TrimRange,
  onProgress?: (ratio: number) => void,
): Promise<TrimResult> {
  const { ext, attempts } = buildTrimAttempts(collection, range);
  const maxBytes = qualityMaxBytes(collection);
  let best: Blob | null = null;

  for (const attempt of attempts) {
    const blob = await transcodeAV(input, inputExt, attempt, ext, onProgress);

    if (blob.size <= maxBytes) {
      return { blob, ext, fitsCap: true };
    }

    best ??= blob;
  }

  if (best === null) {
    throw new Error(`Empty transcode plan for ${collection}`);
  }

  return { blob: best, ext, fitsCap: false };
}
