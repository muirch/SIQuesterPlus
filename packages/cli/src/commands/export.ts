/**
 * `siq export` — package structure as JSON or YAML, to a file (`-o`) or
 * stdout. The format defaults to json and is inferred from a `.yaml`/`.yml`
 * output extension when `--format` is omitted.
 */

import { writeFile } from 'node:fs/promises';

import { closeDocument, openDocument } from '@siquesterplus/core';
import { Option, type Command } from 'commander';
import { stringify as yamlStringify } from 'yaml';

import { outLine } from '../io.js';
import { openPackageBlob } from '../lib/files.js';
import { serializePackage } from '../lib/serializePackage.js';
import type { CliContext } from '../main.js';

interface ExportOptions {
  format?: 'json' | 'yaml';
  output?: string;
}

export function registerExportCommand(program: Command, ctx: CliContext): void {
  const { t, io } = ctx;

  program
    .command('export')
    .description(t('export.description'))
    .argument('<file>', t('export.fileArg'))
    .addOption(new Option('--format <format>', t('export.formatOption')).choices(['json', 'yaml']))
    .option('-o, --output <out>', t('common.outputOption'))
    .option('--lang <code>', t('cli.langOption'))
    .action(async (file: string, options: ExportOptions) => {
      const doc = await openDocument(await openPackageBlob(ctx, file));

      try {
        const data = serializePackage(doc);
        const format =
          options.format ??
          (options.output !== undefined && /\.ya?ml$/i.test(options.output) ? 'yaml' : 'json');
        const text = format === 'yaml' ? yamlStringify(data) : `${JSON.stringify(data, null, 2)}\n`;

        if (options.output === undefined) {
          io.out(text);
        } else {
          await writeFile(options.output, text);
          outLine(io, t('export.done', { path: file, out: options.output }));
        }
      } finally {
        await closeDocument(doc);
      }
    });
}
