/**
 * Legacy v4 number-set string syntax: `N`, `[min;max]`, `[min;max]/step`.
 *
 * Port of TypeConverters/NumberSetTypeConverter.cs (parse) and
 * Core/NumberSet.cs `ToString` (format). Used by the v4→v5 upgrade for the
 * `cost` param of cat/bagcat questions.
 */

import type { NumberSet } from './types.js';

const NUMBER_SET_RE = /\[(\d+);(\d+)\](?:\/(\d+))?/;

/** Parses the legacy string syntax; returns undefined when nothing matches. */
export function parseNumberSet(value: string): NumberSet | undefined {
  const single = parseInt32(value);

  if (single !== undefined) {
    return { minimum: single, maximum: single, step: 0 };
  }

  const match = NUMBER_SET_RE.exec(value);

  if (match === null) {
    return undefined;
  }

  const minimum = parseInt32(match[1]) ?? 0;
  const maximum = parseInt32(match[2]) ?? 0;
  const step =
    match[3] === undefined ? maximum - minimum : (parseInt32(match[3]) ?? maximum - minimum);

  return { minimum, maximum, step };
}

/** Formats per NumberSet.ToString: brackets collapse when min == max. */
export function formatNumberSet(set: NumberSet): string {
  if (set.minimum === set.maximum) {
    return String(set.minimum);
  }

  const range = `[${String(set.minimum)};${String(set.maximum)}]`;

  return set.step === set.maximum - set.minimum || set.step === 0
    ? range
    : `${range}/${String(set.step)}`;
}

/**
 * C# `int.TryParse` equivalent for the strings this format contains: optional
 * sign, decimal digits only. Returns undefined on failure (callers decide the
 * TryParse `out` default).
 */
export function parseInt32(value: string | undefined | null): number | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }

  const trimmed = value.trim();

  if (!/^[+-]?\d+$/.test(trimmed)) {
    return undefined;
  }

  const parsed = Number(trimmed);
  return parsed >= -2147483648 && parsed <= 2147483647 ? parsed : undefined;
}
