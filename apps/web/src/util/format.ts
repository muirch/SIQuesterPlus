import type { TFunction } from 'i18next';

/** Human-readable byte size using the active locale's unit strings. */
export function formatBytes(bytes: number, t: TFunction): string {
  if (bytes < 1024) {
    return t('common.bytes', { n: bytes });
  }
  if (bytes < 1024 * 1024) {
    return t('common.kib', { n: (bytes / 1024).toFixed(1) });
  }
  return t('common.mib', { n: (bytes / (1024 * 1024)).toFixed(1) });
}

/** Locale-aware short timestamp (HH:MM) for autosave/recovery messages. */
export function formatTime(epochMs: number, locale: string): string {
  return new Date(epochMs).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
}
