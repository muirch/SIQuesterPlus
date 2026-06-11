/**
 * `siq unpack` — extract a package into a git-friendly folder (ADR-013).
 *
 * Works at the container level (no model round-trip, no Texts/ merge): every
 * entry is streamed out verbatim, so `pack` can rebuild the archive with
 * identical entry names and bytes. Media land under logical (unescaped)
 * names; non-canonical raw names are recorded in `.siq-meta.json`.
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';

import { CONTENT_XML_ENTRY, SiqContainer } from '@siquesterplus/core';
import type { Command } from 'commander';

import { CliError } from '../errors.js';
import { outLine } from '../io.js';
import { fileWritable, openPackageBlob } from '../lib/files.js';
import { prettyXml } from '../lib/prettyXml.js';
import {
  canonicalEntryName,
  entryDiskPath,
  MANIFEST_FILE,
  PRETTY_XML_FILE,
  type UnpackManifest,
} from '../lib/unpackLayout.js';
import type { CliContext } from '../main.js';

interface UnpackOptions {
  pretty?: boolean;
}

export function registerUnpackCommand(program: Command, ctx: CliContext): void {
  const { t, io } = ctx;

  program
    .command('unpack')
    .description(t('unpack.description'))
    .argument('<file>', t('unpack.fileArg'))
    .argument('<dir>', t('unpack.dirArg'))
    .option('--pretty', t('unpack.prettyOption'))
    .option('--lang <code>', t('cli.langOption'))
    .action(async (file: string, dir: string, options: UnpackOptions) => {
      const container = await SiqContainer.open(await openPackageBlob(ctx, file));

      try {
        const root = resolve(dir);
        await mkdir(root, { recursive: true });

        const rawNames: Record<string, string> = {};
        const usedPaths = new Set<string>();
        let count = 0;

        for (const entry of container.entries.values()) {
          let diskPath = entryDiskPath(entry.entryName);

          // logical-name collision (two raw spellings of one name): keep the
          // raw name on disk for the later entry, exact thanks to the manifest
          if (usedPaths.has(diskPath)) {
            diskPath = entry.entryName;
          }

          usedPaths.add(diskPath);

          const target = resolve(root, diskPath);

          if (relative(root, target).startsWith('..') || resolve(target) === root) {
            throw new CliError(t('unpack.unsafeEntry', { name: entry.entryName }));
          }

          if (canonicalEntryName(diskPath) !== entry.entryName) {
            rawNames[diskPath] = entry.entryName;
          }

          await mkdir(dirname(target), { recursive: true });
          await container.streamEntryData(entry.entryName, fileWritable(target));
          count += 1;
        }

        if (Object.keys(rawNames).length > 0) {
          const manifest: UnpackManifest = { rawNames };
          await writeFile(join(root, MANIFEST_FILE), `${JSON.stringify(manifest, null, 2)}\n`);
        }

        if (options.pretty === true && container.hasEntry(CONTENT_XML_ENTRY)) {
          const xml = await readFile(join(root, CONTENT_XML_ENTRY), 'utf8');
          await writeFile(join(root, PRETTY_XML_FILE), prettyXml(xml));
        }

        outLine(io, t('unpack.done', { entries: t('common.entries', { count }), dir }));
      } finally {
        await container.close();
      }
    });
}
