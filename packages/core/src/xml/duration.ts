/**
 * `duration` attribute codec (.NET TimeSpan, ContentItem.cs).
 *
 * Writes `HH:MM:SS` whole seconds < 24 h (siq-format.md §4 — `TimeSpan.ToString()`
 * would emit days/fractions outside that range, which the XSD forbids).
 * Reads the tolerant `TimeSpan.TryParse` subset found in real packages:
 * `[-][d.]hh:mm[:ss[.fffffff]]`.
 */

const TIMESPAN_RE = /^(-)?(?:(\d+)\.)?(\d{1,2}):(\d{1,2})(?::(\d{1,2})(?:\.(\d{1,7}))?)?$/;

/** Parses a TimeSpan string into seconds; undefined on failure (TryParse → keep default). */
export function parseDuration(value: string): number | undefined {
  const match = TIMESPAN_RE.exec(value.trim());

  if (match === null) {
    return undefined;
  }

  const [, sign, days, hours, minutes, seconds, fraction] = match;
  const h = Number(hours);
  const m = Number(minutes);
  const s = seconds === undefined ? 0 : Number(seconds);

  if (h > 23 || m > 59 || s > 59) {
    return undefined;
  }

  let total = (days === undefined ? 0 : Number(days)) * 86400 + h * 3600 + m * 60 + s;

  if (fraction !== undefined) {
    total += Number(`0.${fraction}`);
  }

  return sign === '-' ? -total : total;
}

/** Formats seconds as `HH:MM:SS`, clamped to whole seconds in [0, 24 h). */
export function formatDuration(totalSeconds: number): string {
  const clamped = Math.min(Math.max(Math.floor(totalSeconds), 0), 86399);
  const h = String(Math.floor(clamped / 3600)).padStart(2, '0');
  const m = String(Math.floor((clamped % 3600) / 60)).padStart(2, '0');
  const s = String(clamped % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}
