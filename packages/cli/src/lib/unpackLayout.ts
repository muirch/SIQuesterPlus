/**
 * The on-disk layout of an unpacked package (ADR-013).
 *
 * Category entries (`Images/…`, `Audio/…`, …) are extracted under their
 * logical (unescaped) names; pack re-escapes them with the core
 * escapeUriString port. Entries whose raw zip name is not the canonical
 * escape of their logical name are recorded in `.siq-meta.json` so pack can
 * reproduce them byte-for-byte. Root entries keep their literal names.
 */

import { escapeUriString, unescapeDataString } from '@siquesterplus/core';

/** Written by unpack only when raw-name exceptions exist; read by pack. */
export const MANIFEST_FILE = '.siq-meta.json';

/** Advisory indented copy written by `unpack --pretty`; ignored by pack. */
export const PRETTY_XML_FILE = 'content.pretty.xml';

/** Files in an unpacked folder that are not package entries. */
export const NON_ENTRY_FILES: ReadonlySet<string> = new Set([MANIFEST_FILE, PRETTY_XML_FILE]);

export interface UnpackManifest {
  /** Disk path (relative, '/'-separated) → raw zip entry name. */
  rawNames: Record<string, string>;
}

/** The disk path a zip entry is extracted to (logical name for categories). */
export function entryDiskPath(entryName: string): string {
  const slash = entryName.indexOf('/');

  if (slash <= 0 || slash === entryName.length - 1) {
    return entryName;
  }

  const category = entryName.slice(0, slash);
  return `${category}/${unescapeDataString(entryName.slice(slash + 1))}`;
}

/** The canonical zip entry name for a disk path (inverse of entryDiskPath). */
export function canonicalEntryName(diskPath: string): string {
  const slash = diskPath.indexOf('/');

  if (slash <= 0 || slash === diskPath.length - 1) {
    return diskPath;
  }

  const category = diskPath.slice(0, slash);
  return `${category}/${escapeUriString(diskPath.slice(slash + 1))}`;
}
