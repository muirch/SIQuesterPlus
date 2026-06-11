/**
 * Thin runner around the system ffmpeg binary (ADR-012). The binary comes
 * from `SIQ_FFMPEG` or PATH; nothing is bundled.
 */

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export function ffmpegBinary(env: Readonly<Record<string, string | undefined>>): string {
  const fromEnv = env.SIQ_FFMPEG;
  return fromEnv === undefined || fromEnv === '' ? 'ffmpeg' : fromEnv;
}

export async function ffmpegAvailable(binary: string): Promise<boolean> {
  try {
    await execFileAsync(binary, ['-version']);
    return true;
  } catch {
    return false;
  }
}

/** Runs one ffmpeg invocation; throws with the stderr tail on failure. */
export async function runFfmpeg(binary: string, args: readonly string[]): Promise<void> {
  try {
    await execFileAsync(binary, ['-hide_banner', '-nostdin', '-y', ...args], {
      maxBuffer: 16 * 1024 * 1024,
    });
  } catch (error) {
    const stderr =
      typeof error === 'object' && error !== null && 'stderr' in error ? String(error.stderr) : '';
    const tail = stderr.trim().split('\n').slice(-3).join(' ');
    throw new Error(tail === '' ? String(error) : tail, { cause: error });
  }
}
