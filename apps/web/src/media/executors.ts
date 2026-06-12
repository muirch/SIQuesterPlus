/**
 * Production executors for runOptimization: canvas for images, ffmpeg.wasm for
 * everything else. Kept apart from optimize.ts so tests can import the
 * orchestrator without transitively touching the browser-only ffmpeg service.
 */
import { transcode } from './ffmpeg.js';
import { compressImageToCap } from './imageEdit.js';
import type { OptimizeExecutors } from './optimize.js';

export function createBrowserExecutors(signal?: AbortSignal): OptimizeExecutors {
  return {
    transcodeAV: (input, inputExt, args, outputExt, onProgress) =>
      transcode({
        input,
        inputExt,
        args,
        outputExt,
        ...(onProgress === undefined ? {} : { onProgress }),
        ...(signal === undefined ? {} : { signal }),
      }),
    compressImage: compressImageToCap,
  };
}
