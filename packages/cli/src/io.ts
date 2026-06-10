/**
 * Output and exit-code conventions of the `siq` tool.
 *
 * - Human-readable output goes to stdout, diagnostics and errors to stderr.
 * - With `--json`, stdout carries exactly one machine-readable JSON document;
 *   codes and data in JSON output are stable and never localized.
 * - Exit codes: 0 = success, 1 = operation failed or validation errors found,
 *   2 = usage error (unknown command/option, missing argument).
 */

export const EXIT_OK = 0;
export const EXIT_FAILURE = 1;
export const EXIT_USAGE = 2;

/** Where command output is written; tests substitute collecting sinks. */
export interface CliIo {
  out(text: string): void;
  err(text: string): void;
}

export function processIo(): CliIo {
  return {
    out(text) {
      process.stdout.write(text);
    },
    err(text) {
      process.stderr.write(text);
    },
  };
}

/** Writes one line to stdout. */
export function outLine(io: CliIo, text = ''): void {
  io.out(`${text}\n`);
}

/** Writes one line to stderr. */
export function errLine(io: CliIo, text = ''): void {
  io.err(`${text}\n`);
}

/** Emits the single JSON document of a `--json` run. */
export function outJson(io: CliIo, value: unknown): void {
  io.out(`${JSON.stringify(value, null, 2)}\n`);
}

/** Formats a byte count for humans, e.g. `3.4 MB` (binary multiples). */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${String(bytes)} B`;
  }

  const units = ['KB', 'MB', 'GB'];
  let value = bytes;
  let unit = 'B';

  for (const next of units) {
    if (value < 1024) {
      break;
    }

    value /= 1024;
    unit = next;
  }

  const rounded = value >= 100 ? value.toFixed(0) : value.toFixed(1);
  return `${rounded} ${unit}`;
}
