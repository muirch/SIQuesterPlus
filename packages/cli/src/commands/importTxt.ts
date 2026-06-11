/**
 * `siq import txt` — build a package from the happy-path text format
 * (lib/parseTxt.ts). Parse errors report the input line number and exit 1.
 */

import { readFile } from 'node:fs/promises';
import { basename, extname } from 'node:path';

import { createDocument } from '@siquesterplus/core';
import type { Command } from 'commander';

import { CliError } from '../errors.js';
import { outLine } from '../io.js';
import { pathExists, saveDocumentToFile } from '../lib/files.js';
import { parseTxt, TxtParseError } from '../lib/parseTxt.js';
import type { CliContext } from '../main.js';

interface ImportTxtOptions {
  output: string;
  name?: string;
  author?: string;
  force?: boolean;
}

export function registerImportCommand(program: Command, ctx: CliContext): void {
  const { t, io } = ctx;

  const importCommand = program.command('import').description(t('import.description'));

  importCommand
    .command('txt')
    .description(t('import.txt.description'))
    .argument('<file>', t('import.txt.fileArg'))
    .requiredOption('-o, --output <out>', t('common.outputOption'))
    .option('--name <name>', t('import.txt.nameOption'))
    .option('--author <author>', t('import.txt.authorOption'))
    .option('--force', t('common.forceOption'))
    .option('--lang <code>', t('cli.langOption'))
    .action(async (file: string, options: ImportTxtOptions) => {
      if (options.force !== true && (await pathExists(options.output))) {
        throw new CliError(t('common.fileExists', { path: options.output }));
      }

      let text: string;

      try {
        text = await readFile(file, 'utf8');
      } catch {
        throw new CliError(t('common.fileNotFound', { path: file }));
      }

      let parsed;

      try {
        parsed = parseTxt(text, t('new.roundName', { number: 1 }));
      } catch (error) {
        if (error instanceof TxtParseError) {
          throw new CliError(
            t('import.txt.parseError', {
              path: file,
              line: error.line,
              message: t(`import.txt.${error.messageKey}`),
            }),
          );
        }

        throw error;
      }

      if (parsed.themeCount === 0) {
        throw new CliError(t('import.txt.noThemes', { path: file }));
      }

      const name = options.name ?? basename(file, extname(file));
      const doc = createDocument(name, options.author ?? '');

      if (options.author === undefined) {
        doc.package.info.authors = [];
      }

      doc.package.language = ctx.lang === 'ru' ? 'ru-RU' : 'en-US';
      doc.package.rounds = parsed.rounds;

      await saveDocumentToFile(doc, options.output);

      outLine(
        io,
        t('import.txt.done', {
          questions: t('common.questions', { count: parsed.questionCount }),
          themes: t('common.themes', { count: parsed.themeCount }),
          out: options.output,
        }),
      );
    });
}
