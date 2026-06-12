import { describe, expect, it } from 'vitest';

import {
  buildTrimAttempts,
  clampTrimRange,
  formatFfmpegTime,
  trimMedia,
  type TranscodeFn,
} from '../src/media/trim.js';

function blobOfSize(bytes: number): Blob {
  return new Blob([new Uint8Array(bytes)]);
}

describe('clampTrimRange', () => {
  it('clamps to [0, duration] and keeps start <= end', () => {
    expect(clampTrimRange({ start: -1, end: 99 }, 10)).toEqual({ start: 0, end: 10 });
    expect(clampTrimRange({ start: 4, end: 2 }, 10)).toEqual({ start: 4, end: 4 });
    expect(clampTrimRange({ start: 2.5, end: 7.5 }, 10)).toEqual({ start: 2.5, end: 7.5 });
  });
});

describe('formatFfmpegTime', () => {
  it('formats fixed 3-decimal seconds', () => {
    expect(formatFfmpegTime(0)).toBe('0.000');
    expect(formatFfmpegTime(12.3456)).toBe('12.346');
  });
});

describe('buildTrimAttempts', () => {
  it('prepends the output-side trim window to every audio rung (mp3, ADR-018)', () => {
    const { ext, attempts } = buildTrimAttempts('Audio', { start: 1, end: 3.5 });

    expect(ext).toBe('.mp3');
    expect(attempts[0]).toEqual([
      '-ss',
      '1.000',
      '-to',
      '3.500',
      '-vn',
      '-c:a',
      'libmp3lame',
      '-b:a',
      '128k',
    ]);
    expect(attempts).toHaveLength(3);
    // every rung carries the same window
    for (const attempt of attempts) {
      expect(attempt.slice(0, 4)).toEqual(['-ss', '1.000', '-to', '3.500']);
    }
  });

  it('targets mp4 with the x264 ladder for video', () => {
    const { ext, attempts } = buildTrimAttempts('Video', { start: 0, end: 2 });

    expect(ext).toBe('.mp4');
    expect(attempts[0]?.slice(4, 6)).toEqual(['-c:v', 'libx264']);
    expect(attempts).toHaveLength(3);
  });
});

describe('trimMedia', () => {
  it('returns the first rung that fits the cap', async () => {
    const calls: (readonly string[])[] = [];
    const sizes = [6 * 1024 * 1024, 4 * 1024 * 1024];
    const transcodeAV: TranscodeFn = (_input, _inExt, args) => {
      calls.push(args);
      return Promise.resolve(blobOfSize(sizes[calls.length - 1] ?? 0));
    };

    const result = await trimMedia(transcodeAV, blobOfSize(10), '.wav', 'Audio', {
      start: 0,
      end: 5,
    });

    expect(result.fitsCap).toBe(true);
    expect(result.ext).toBe('.mp3');
    expect(result.blob.size).toBe(4 * 1024 * 1024);
    expect(calls).toHaveLength(2);
    expect(calls[1]?.slice(4)).toEqual(['-vn', '-c:a', 'libmp3lame', '-b:a', '96k']);
  });

  it('keeps the highest-quality result when nothing fits', async () => {
    let call = 0;
    const transcodeAV: TranscodeFn = () => {
      call += 1;
      // descending sizes, all over the 5 MiB audio cap
      return Promise.resolve(blobOfSize(8 * 1024 * 1024 - call));
    };

    const result = await trimMedia(transcodeAV, blobOfSize(10), '.wav', 'Audio', {
      start: 0,
      end: 5,
    });

    expect(result.fitsCap).toBe(false);
    expect(call).toBe(3); // walked the whole ladder
    expect(result.blob.size).toBe(8 * 1024 * 1024 - 1); // the first (best) rung
  });

  it('propagates transcode failures', async () => {
    const transcodeAV: TranscodeFn = () => Promise.reject(new Error('boom'));

    await expect(
      trimMedia(transcodeAV, blobOfSize(10), '.wav', 'Audio', { start: 0, end: 5 }),
    ).rejects.toThrow('boom');
  });

  it('forwards the progress callback to the executor', async () => {
    const seen: number[] = [];
    const transcodeAV: TranscodeFn = (_i, _e, _a, _o, onProgress) => {
      onProgress?.(0.5);
      return Promise.resolve(blobOfSize(100));
    };

    await trimMedia(transcodeAV, blobOfSize(10), '.wav', 'Audio', { start: 0, end: 5 }, (ratio) => {
      seen.push(ratio);
    });

    expect(seen).toEqual([0.5]);
  });
});
