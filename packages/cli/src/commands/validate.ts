/**
 * `siq validate` — semantic lint with CI-friendly exit codes: 0 = no errors
 * (warnings allowed), 1 = errors found or the package could not be opened.
 * `--json` emits one stable machine-readable document on stdout.
 */

import { closeDocument, openDocument, validatePackage } from '@siquesterplus/core';
import type { Command } from 'commander';

import { errLine, EXIT_FAILURE, outJson, outLine } from '../io.js';
import { openPackageBlob } from '../lib/files.js';
import type { CliContext } from '../main.js';

interface ValidateOptions {
  quality?: boolean;
  json?: boolean;
}

export function registerValidateCommand(program: Command, ctx: CliContext): void {
  const { t, io } = ctx;

  program
    .command('validate')
    .description(t('validate.description'))
    .argument('<file>', t('validate.fileArg'))
    .option('--quality', t('validate.qualityOption'))
    .option('--json', t('common.jsonOption'))
    .option('--lang <code>', t('cli.langOption'))
    .action(async (file: string, options: ValidateOptions) => {
      const doc = await openDocument(await openPackageBlob(ctx, file));

      try {
        if (options.quality === true) {
          doc.package.hasQualityControl = true;
        }

        const issues = validatePackage(doc);
        const errorCount = issues.filter((issue) => issue.severity === 'error').length;
        const warningCount = issues.length - errorCount;

        if (options.json === true) {
          outJson(io, {
            file,
            qualityChecked: doc.package.hasQualityControl,
            errorCount,
            warningCount,
            issues,
          });
        } else {
          for (const issue of issues) {
            const severity =
              issue.severity === 'error'
                ? t('validate.severityError')
                : t('validate.severityWarning');
            errLine(io, `${severity}: [${issue.code}] ${issue.path} — ${issue.message}`);
          }

          if (issues.length === 0) {
            outLine(io, t('validate.clean', { path: file }));
          } else {
            outLine(
              io,
              t('validate.summary', {
                path: file,
                errors: t('validate.errors', { count: errorCount }),
                warnings: t('validate.warnings', { count: warningCount }),
              }),
            );
          }
        }

        if (errorCount > 0) {
          ctx.exitCode = EXIT_FAILURE;
        }
      } finally {
        await closeDocument(doc);
      }
    });
}
