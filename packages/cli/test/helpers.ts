import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { runCli } from '../src/main.js';

/** The immutable golden fixtures of the core package (read-only). */
export const FIXTURES_DIR = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../core/test/fixtures',
);

export function fixturePath(name: string): string {
  return join(FIXTURES_DIR, name);
}

export interface CliResult {
  code: number;
  stdout: string;
  stderr: string;
}

/** Runs the real CLI in-process with collecting io sinks. */
export async function run(
  argv: readonly string[],
  env: Readonly<Record<string, string | undefined>> = { SIQ_LANG: 'en' },
): Promise<CliResult> {
  let stdout = '';
  let stderr = '';

  const code = await runCli(
    argv,
    {
      out(text) {
        stdout += text;
      },
      err(text) {
        stderr += text;
      },
    },
    env,
  );

  return { code, stdout, stderr };
}

/** Creates a temp dir and hands it to `fn`; always removed afterwards. */
export async function withTempDir<T>(fn: (dir: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), 'siq-cli-test-'));

  try {
    return await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
