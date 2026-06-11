/**
 * `siq stats` — structure counts, question types, media sizes and hash
 * coverage. Sizes come from the zip central directory (core packageStats);
 * media data is never read.
 */

import { closeDocument, MEDIA_COLLECTIONS, openDocument, packageStats } from '@siquesterplus/core';
import type { Command } from 'commander';

import { formatBytes, outJson, outLine } from '../io.js';
import { openPackageBlob } from '../lib/files.js';
import type { CliContext } from '../main.js';

interface StatsOptions {
  json?: boolean;
}

export function registerStatsCommand(program: Command, ctx: CliContext): void {
  const { t, io } = ctx;

  program
    .command('stats')
    .description(t('stats.description'))
    .argument('<file>', t('stats.fileArg'))
    .option('--json', t('common.jsonOption'))
    .option('--lang <code>', t('cli.langOption'))
    .action(async (file: string, options: StatsOptions) => {
      const doc = await openDocument(await openPackageBlob(ctx, file));

      try {
        const stats = packageStats(doc);
        const pkg = doc.package;

        if (options.json === true) {
          outJson(io, {
            file,
            name: pkg.name,
            authors: pkg.info.authors,
            qualityControl: pkg.hasQualityControl,
            ...stats,
          });
          return;
        }

        outLine(io, `${t('stats.name')}: ${pkg.name}`);

        if (pkg.info.authors.length > 0) {
          outLine(io, `${t('stats.authors')}: ${pkg.info.authors.join(', ')}`);
        }

        outLine(
          io,
          t('stats.structure', {
            rounds: t('common.rounds', { count: stats.roundCount }),
            themes: t('common.themes', { count: stats.themeCount }),
            questions: t('common.questions', { count: stats.questionCount }),
          }),
        );

        const typed = Object.entries(stats.questionsByType);

        if (typed.length > 0) {
          outLine(io, `${t('stats.questionsByType')}:`);

          for (const [type, count] of typed) {
            outLine(io, `  ${type === '' ? t('stats.defaultType') : type}: ${String(count)}`);
          }
        }

        outLine(io, `${t('stats.media')}:`);
        let totalBytes = 0;

        for (const collection of MEDIA_COLLECTIONS) {
          const media = stats.media[collection];
          totalBytes += media.totalBytes;

          if (media.fileCount === 0) {
            continue;
          }

          outLine(
            io,
            '  ' +
              t('stats.mediaLine', {
                collection,
                files: t('common.files', { count: media.fileCount }),
                size: formatBytes(media.totalBytes),
                hashed: media.hashedCount,
              }),
          );
        }

        outLine(io, t('stats.mediaTotal', { size: formatBytes(totalBytes) }));
        outLine(
          io,
          `${t('stats.quality')}: ${pkg.hasQualityControl ? t('common.yes') : t('common.no')}`,
        );
      } finally {
        await closeDocument(doc);
      }
    });
}
