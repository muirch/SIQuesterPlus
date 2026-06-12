import type { ImageLadderStep } from '@siquesterplus/core';
import { describe, expect, it } from 'vitest';

import { extensionForImageType, walkImageLadder } from '../src/media/imageEdit.js';

const LADDER: ImageLadderStep[] = [
  { maxWidth: 1600, quality: 0.8 },
  { maxWidth: 1600, quality: 0.6 },
  { maxWidth: 1280, quality: 0.45 },
  { maxWidth: 800, quality: 0.3 },
];

function encoderWithSizes(sizes: number[]): {
  encode: (step: ImageLadderStep) => Promise<Blob>;
  calls: ImageLadderStep[];
} {
  const calls: ImageLadderStep[] = [];
  return {
    calls,
    encode: (step) => {
      calls.push(step);
      return Promise.resolve(new Blob([new Uint8Array(sizes[calls.length - 1] ?? 0)]));
    },
  };
}

describe('walkImageLadder', () => {
  it('returns the first rung that fits with its step', async () => {
    const { encode, calls } = encoderWithSizes([5000, 900, 100]);

    const fit = await walkImageLadder(LADDER, 1000, encode);

    expect(fit?.blob.size).toBe(900);
    expect(fit?.step).toEqual({ maxWidth: 1600, quality: 0.6 });
    // stops as soon as a rung fits — no extra encodes
    expect(calls).toEqual([LADDER[0], LADDER[1]]);
  });

  it('walks rungs in ladder order', async () => {
    const { encode, calls } = encoderWithSizes([5000, 4000, 3000, 500]);

    const fit = await walkImageLadder(LADDER, 1000, encode);

    expect(fit?.step).toEqual({ maxWidth: 800, quality: 0.3 });
    expect(calls).toEqual(LADDER);
  });

  it('returns null when even the last rung is too large', async () => {
    const { encode, calls } = encoderWithSizes([5000, 4000, 3000, 2000]);

    expect(await walkImageLadder(LADDER, 1000, encode)).toBeNull();
    expect(calls).toHaveLength(4);
  });

  it('propagates encoder failures', async () => {
    await expect(
      walkImageLadder(LADDER, 1000, () => Promise.reject(new Error('encode failed'))),
    ).rejects.toThrow('encode failed');
  });
});

describe('extensionForImageType', () => {
  it('maps mime types to siq extensions', () => {
    expect(extensionForImageType('image/webp')).toBe('.webp');
    expect(extensionForImageType('image/jpeg')).toBe('.jpg');
  });
});
