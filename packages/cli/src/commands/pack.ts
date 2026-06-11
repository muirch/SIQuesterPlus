/**
 * `siq pack` — rebuild a .siq from an unpacked folder; the exact inverse of
 * `siq unpack` (ADR-013). Entry names come from re-escaping logical names
 * (or the `.siq-meta.json` manifest for non-canonical raw names). Entries in
 * category folders are stored uncompressed, root streams deflated, matching
 * the reference writer (siq-format.md §1.2). Files are streamed one at a
 * time — the archive is never buffered.
 */

import { openAsBlob } from 'node:fs';
import { mkdir, readdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { CollectionNames, CONTENT_XML_ENTRY, writeZip, type SaveEntry } from '@siquesterplus/core';
import type { Command } from 'commander';

import { CliError } from '../errors.js';
import { outLine } from '../io.js';
import { fileWritable, pathExists } from '../lib/files.js';
import {
  canonicalEntryName,
  MANIFEST_FILE,
  NON_ENTRY_FILES,
  type UnpackManifest,
} from '../lib/unpackLayout.js';
import type { CliContext } from '../main.js';

/** quality.marker plus any other root file is written before media folders. */
const QUALITY_MARKER = 'quality.marker';

/** Fixed folder emit order: known collections first, the rest alphabetical. */
const KNOWN_FOLDER_ORDER: readonly string[] = [
  CollectionNames.Images,
  CollectionNames.Audio,
  CollectionNames.Video,
  CollectionNames.Html,
  CollectionNames.Texts,
];

export function registerPackCommand(program: Command, ctx: CliContext): void {
  const { t, io } = ctx;

  program
    .command('pack')
    .description(t('pack.description'))
    .argument('<dir>', t('pack.dirArg'))
    .argument('<file>', t('pack.fileArg'))
    .option('--lang <code>', t('cli.langOption'))
    .action(async (dir: string, file: string) => {
      if (!(await pathExists(join(dir, CONTENT_XML_ENTRY)))) {
        throw new CliError(t('pack.missingContentXml', { dir }));
      }

      const manifest = await readManifest(dir);
      const plan = await planEntries(dir, manifest);

      await mkdir(dirname(join(file)), { recursive: true });
      await writeZip(fileWritable(file), toSaveEntries(dir, plan));

      outLine(
        io,
        t('pack.done', {
          dir,
          path: file,
          entries: t('common.entries', { count: plan.length }),
        }),
      );
    });
}

interface PlannedEntry {
  /** Path relative to the unpacked folder, '/'-separated. */
  diskPath: string;
  entryName: string;
  store: boolean;
}

async function readManifest(dir: string): Promise<UnpackManifest> {
  const path = join(dir, MANIFEST_FILE);

  if (!(await pathExists(path))) {
    return { rawNames: {} };
  }

  return JSON.parse(await readFile(path, 'utf8')) as UnpackManifest;
}

/** Deterministic entry order: content.xml, quality.marker, root files, folders. */
async function planEntries(dir: string, manifest: UnpackManifest): Promise<PlannedEntry[]> {
  const plan: PlannedEntry[] = [];
  const entryName = (diskPath: string): string =>
    manifest.rawNames[diskPath] ?? canonicalEntryName(diskPath);

  plan.push({ diskPath: CONTENT_XML_ENTRY, entryName: CONTENT_XML_ENTRY, store: false });

  const items = await readdir(dir, { withFileTypes: true });
  items.sort((a, b) => a.name.localeCompare(b.name, 'en'));

  const rootFiles = items.filter((item) => item.isFile()).map((item) => item.name);
  const folders = items.filter((item) => item.isDirectory()).map((item) => item.name);

  folders.sort((a, b) => folderRank(a) - folderRank(b) || a.localeCompare(b, 'en'));

  if (rootFiles.includes(QUALITY_MARKER)) {
    plan.push({ diskPath: QUALITY_MARKER, entryName: QUALITY_MARKER, store: true });
  }

  for (const name of rootFiles) {
    if (name === CONTENT_XML_ENTRY || name === QUALITY_MARKER || NON_ENTRY_FILES.has(name)) {
      continue;
    }

    plan.push({ diskPath: name, entryName: entryName(name), store: false });
  }

  for (const folder of folders) {
    for (const rest of await walkFiles(join(dir, folder))) {
      const diskPath = `${folder}/${rest}`;
      // media entries are stored uncompressed (siq-format.md §1.2)
      plan.push({ diskPath, entryName: entryName(diskPath), store: true });
    }
  }

  return plan;
}

function folderRank(name: string): number {
  const index = KNOWN_FOLDER_ORDER.indexOf(name);
  return index === -1 ? KNOWN_FOLDER_ORDER.length : index;
}

/** Relative '/'-separated paths of all files under `root`, sorted, recursive. */
async function walkFiles(root: string, prefix = ''): Promise<string[]> {
  const paths: string[] = [];
  const items = await readdir(join(root, prefix), { withFileTypes: true });
  items.sort((a, b) => a.name.localeCompare(b.name, 'en'));

  for (const item of items) {
    const rel = prefix === '' ? item.name : `${prefix}/${item.name}`;

    if (item.isDirectory()) {
      paths.push(...(await walkFiles(root, rel)));
    } else if (item.isFile()) {
      paths.push(rel);
    }
  }

  return paths;
}

async function* toSaveEntries(dir: string, plan: PlannedEntry[]): AsyncGenerator<SaveEntry> {
  for (const planned of plan) {
    yield {
      name: planned.entryName,
      source: { kind: 'blob', data: await openAsBlob(join(dir, ...planned.diskPath.split('/'))) },
      store: planned.store,
    };
  }
}
