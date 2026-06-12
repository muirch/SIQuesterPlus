/**
 * Lazy ffmpeg.wasm transcode service (ADR-015). The single-threaded
 * @ffmpeg/core (~31 MB, self-hosted) is downloaded on first use and kept for
 * the session; one exec runs at a time over a single wasm FS, with the input
 * and output deleted after every call — one file in flight, never more.
 *
 * Browser-only by design: `@ffmpeg/ffmpeg` resolves to an empty module under
 * Node, so it is imported dynamically here and this module must never be
 * imported from tests — everything above it takes injected executors instead.
 */
import type { FFmpeg } from '@ffmpeg/ffmpeg';
import coreJsUrl from '@ffmpeg/core?url';
import coreWasmUrl from '@ffmpeg/core/wasm?url';

export interface TranscodeRequest {
  input: Blob;
  /** Extension of the input, `'.mp3'` form (getFileExtension output). */
  inputExt: string;
  /** ffmpeg arguments placed between `-i <in>` and `<out>`. */
  args: readonly string[];
  /** Extension of the output, decides the container ffmpeg writes. */
  outputExt: string;
  /** Transcode progress, clamped to 0..1 (only reliable for equal durations). */
  onProgress?: (ratio: number) => void;
  signal?: AbortSignal;
}

const LOG_TAIL_LINES = 20;

let instance: Promise<FFmpeg> | null = null;
let logTail: string[] = [];
/** Serializes transcodes: one wasm instance, one exec at a time. */
let queue: Promise<unknown> = Promise.resolve();

function rememberLog(message: string): void {
  logTail.push(message);
  if (logTail.length > LOG_TAIL_LINES) logTail.shift();
}

async function loadFFmpeg(): Promise<FFmpeg> {
  // dynamic import only — see the module comment
  const { FFmpeg } = await import('@ffmpeg/ffmpeg');
  const ffmpeg = new FFmpeg();
  ffmpeg.on('log', ({ message }) => {
    rememberLog(message);
  });
  await ffmpeg.load({ coreURL: coreJsUrl, wasmURL: coreWasmUrl });
  return ffmpeg;
}

function getFFmpeg(): Promise<FFmpeg> {
  instance ??= loadFFmpeg().catch((error: unknown) => {
    instance = null; // a failed download must not poison later attempts
    throw error;
  });
  return instance;
}

/** True once the ffmpeg core download has been kicked off (UI download hint). */
export function isFfmpegLoaded(): boolean {
  return instance !== null;
}

/** Terminates the worker (kills a running exec) and drops the instance. */
export function cancelAndReset(): void {
  const current = instance;
  instance = null;
  if (current !== null) {
    current
      .then((ffmpeg) => {
        ffmpeg.terminate();
      })
      .catch(() => undefined);
  }
}

function abortError(): DOMException {
  return new DOMException('The transcode was aborted.', 'AbortError');
}

/** A function call defeats TS narrowing: `aborted` flips concurrently. */
function isAborted(signal: AbortSignal | undefined): boolean {
  return signal?.aborted ?? false;
}

/** Runs one ffmpeg pass over a single file and returns the output bytes. */
export function transcode(request: TranscodeRequest): Promise<Blob> {
  const run = queue.then(() => runTranscode(request));
  queue = run.catch(() => undefined);
  return run;
}

async function runTranscode(request: TranscodeRequest): Promise<Blob> {
  const { input, inputExt, args, outputExt, onProgress, signal } = request;

  if (isAborted(signal)) throw abortError();

  const ffmpeg = await getFFmpeg();

  if (isAborted(signal)) throw abortError();

  const inName = `in${inputExt === '' ? '.bin' : inputExt}`;
  const outName = `out${outputExt}`;

  const handleProgress = ({ progress }: { progress: number; time: number }): void => {
    onProgress?.(Math.min(1, Math.max(0, progress)));
  };
  const handleAbort = (): void => {
    cancelAndReset(); // terminate() is the only way to stop a running exec
  };

  if (onProgress !== undefined) ffmpeg.on('progress', handleProgress);
  signal?.addEventListener('abort', handleAbort, { once: true });

  try {
    await ffmpeg.writeFile(inName, new Uint8Array(await input.arrayBuffer()));
    logTail = [];

    const code = await ffmpeg.exec(['-i', inName, ...args, outName]);

    if (code !== 0) {
      throw new Error(`ffmpeg exited with code ${String(code)}:\n${logTail.join('\n')}`);
    }

    const data = await ffmpeg.readFile(outName);

    if (typeof data === 'string') {
      throw new Error('ffmpeg returned text where binary output was expected');
    }

    // copy: the wasm-side view may be SharedArrayBuffer-backed, Blob needs ArrayBuffer
    return new Blob([new Uint8Array(data)]);
  } catch (error) {
    throw isAborted(signal) ? abortError() : error;
  } finally {
    signal?.removeEventListener('abort', handleAbort);
    if (onProgress !== undefined) ffmpeg.off('progress', handleProgress);
    // termination on abort tears the whole FS down with the worker; otherwise
    // both names must go so the next file starts from an empty FS
    await Promise.allSettled([ffmpeg.deleteFile(inName), ffmpeg.deleteFile(outName)]);
  }
}
