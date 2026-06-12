/**
 * Web-runtime deviation from the shared optimize policy (ADR-018): libopus in
 * the single-thread @ffmpeg/core 0.12.x build crashes with "memory access out
 * of bounds" on any stereo input (upstream build bug; mono encodes fine), so
 * the browser targets mp3 via libmp3lame for audio. The CLI's native ffmpeg
 * keeps the canonical opus plan from core.
 */
import {
  FFMPEG_OPTIMIZE_PLANS,
  type MediaCollection,
  type OptimizePlan,
} from '@siquesterplus/core';

export const WASM_AUDIO_PLAN: OptimizePlan = {
  ext: '.mp3',
  attempts: [
    ['-c:a', 'libmp3lame', '-b:a', '128k'],
    ['-c:a', 'libmp3lame', '-b:a', '96k'],
    ['-c:a', 'libmp3lame', '-b:a', '64k'],
  ],
};

/** The transcode plan the browser executors use for a collection. */
export function wasmPlanFor(collection: MediaCollection): OptimizePlan | undefined {
  return collection === 'Audio' ? WASM_AUDIO_PLAN : FFMPEG_OPTIMIZE_PLANS[collection];
}
