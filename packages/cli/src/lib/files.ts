/**
 * Node filesystem adapters around the platform-neutral core API.
 * Packages are opened as lazy Blobs (fs.openAsBlob) and saved by streaming —
 * a 150 MB package is never buffered (architecture.md memory rule).
 */

import { createWriteStream, openAsBlob } from 'node:fs';
import { mkdir, rename, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { Writable } from 'node:stream';

import { saveDocument, type SiqDocument } from '@siquesterplus/core';

import { CliError } from '../errors.js';
import type { CliContext } from '../main.js';

/** Opens a package file as a lazy Blob, with a localized not-found error. */
export async function openPackageBlob(ctx: CliContext, path: string): Promise<Blob> {
  try {
    return await openAsBlob(path);
  } catch {
    throw new CliError(ctx.t('common.fileNotFound', { path }));
  }
}

export async function pathExists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

/** A web WritableStream over a freshly created file. */
export function fileWritable(path: string): WritableStream<Uint8Array> {
  return Writable.toWeb(createWriteStream(path)) as WritableStream<Uint8Array>;
}

/** Saves a document to `path` (parent directories created as needed). */
export async function saveDocumentToFile(doc: SiqDocument, path: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await saveDocument(doc, fileWritable(path));
}

/**
 * Saves a document over a path its own container may still be reading from:
 * writes a sibling temp file first, then renames it into place.
 */
export async function saveDocumentReplacing(doc: SiqDocument, path: string): Promise<void> {
  const tempPath = join(dirname(path), `.${Date.now().toString(36)}.siq.tmp`);
  await saveDocument(doc, fileWritable(tempPath));
  await rename(tempPath, path);
}
