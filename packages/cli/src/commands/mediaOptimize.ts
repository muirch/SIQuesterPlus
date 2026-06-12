/**
 * `siq media optimize` — transcode media that exceed the quality-control
 * limits (size caps or extension whitelists, Models/Quality.cs) down to
 * compliant formats with system ffmpeg (ADR-012): images → webp,
 * audio → opus, video → mp4/h264. Each file walks a quality ladder until it
 * fits; files that cannot be fitted are reported and kept unchanged.
 */

import { openAsBlob } from 'node:fs';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  addFile,
  closeDocument,
  FFMPEG_OPTIMIZE_PLANS,
  getFile,
  getFileExtension,
  listFiles,
  mediaFileSize,
  needsMediaOptimization,
  openDocument,
  qualityMaxBytes,
  removeFile,
  replacementName,
  updateMediaReferences,
  type MediaCollection,
  type OptimizePlan,
  type SiqDocument,
} from '@siquesterplus/core';
import type { Command } from 'commander';

import { CliError } from '../errors.js';
import { errLine, formatBytes, outLine } from '../io.js';
import {
  fileWritable,
  openPackageBlob,
  saveDocumentReplacing,
  saveDocumentToFile,
} from '../lib/files.js';
import { ffmpegAvailable, ffmpegBinary, runFfmpeg } from '../lib/ffmpeg.js';
import type { CliContext } from '../main.js';

interface OptimizeOptions {
  output?: string;
}

export function registerMediaCommand(program: Command, ctx: CliContext): void {
  const { t, io } = ctx;

  const media = program.command('media').description(t('media.description'));

  media
    .command('optimize')
    .description(t('media.optimize.description'))
    .argument('<file>', t('media.optimize.fileArg'))
    .option('-o, --output <out>', t('media.optimize.outputOption'))
    .option('--lang <code>', t('cli.langOption'))
    .action(async (file: string, options: OptimizeOptions) => {
      const binary = ffmpegBinary(ctx.env);

      if (!(await ffmpegAvailable(binary))) {
        throw new CliError(t('media.optimize.ffmpegMissing'));
      }

      const doc = await openDocument(await openPackageBlob(ctx, file));
      const workDir = await mkdtemp(join(tmpdir(), 'siq-optimize-'));
      let converted = 0;

      try {
        for (const [collection, plan] of Object.entries(FFMPEG_OPTIMIZE_PLANS) as [
          MediaCollection,
          OptimizePlan | undefined,
        ][]) {
          if (plan === undefined) {
            continue;
          }

          for (const name of listFiles(doc, collection)) {
            if (await optimizeFile(ctx, doc, collection, plan, name, binary, workDir)) {
              converted += 1;
            }
          }
        }

        if (converted === 0) {
          outLine(io, t('media.optimize.nothingToDo'));

          // with an explicit output, still produce the requested copy
          if (options.output !== undefined) {
            await saveDocumentToFile(doc, options.output);
          }

          return;
        }

        const target = options.output ?? file;

        if (options.output === undefined) {
          await saveDocumentReplacing(doc, target);
        } else {
          await saveDocumentToFile(doc, target);
        }

        outLine(
          io,
          t('media.optimize.done', {
            files: t('common.files', { count: converted }),
            path: target,
          }),
        );
      } finally {
        await closeDocument(doc);
        await rm(workDir, { recursive: true, force: true });
      }
    });
}

/** True when the file was transcoded and replaced in the document. */
async function optimizeFile(
  ctx: CliContext,
  doc: SiqDocument,
  collection: MediaCollection,
  plan: OptimizePlan,
  name: string,
  binary: string,
  workDir: string,
): Promise<boolean> {
  const { t, io } = ctx;
  const maxBytes = qualityMaxBytes(collection);
  const size = mediaFileSize(doc, collection, name);
  const extension = getFileExtension(name);

  if (size === undefined || !needsMediaOptimization(doc, collection, name)) {
    return false;
  }

  const data = await getFile(doc, collection, name);

  if (data === null) {
    return false;
  }

  const inPath = join(workDir, `in-${String(Date.now())}${extension || '.bin'}`);
  await data.stream().pipeTo(fileWritable(inPath));

  const fileLabel = `${collection}/${name}`;
  let outPath: string | undefined;

  for (const [index, attempt] of plan.attempts.entries()) {
    const candidate = join(workDir, `out-${String(Date.now())}-${String(index)}${plan.ext}`);

    try {
      await runFfmpeg(binary, ['-i', inPath, ...attempt, candidate]);
    } catch (error) {
      throw new CliError(
        t('media.optimize.ffmpegFailed', {
          file: fileLabel,
          message: error instanceof Error ? error.message : String(error),
        }),
      );
    }

    if ((await stat(candidate)).size <= maxBytes) {
      outPath = candidate;
      break;
    }
  }

  if (outPath === undefined) {
    errLine(io, t('media.optimize.failed', { file: fileLabel, limit: formatBytes(maxBytes) }));
    return false;
  }

  const newName = replacementName(doc, collection, name, plan.ext);
  removeFile(doc, collection, name);
  addFile(doc, collection, newName, await openAsBlob(outPath));

  if (newName !== name) {
    updateMediaReferences(doc.package, collection, name, newName);
  }

  outLine(
    ctx.io,
    t('media.optimize.converted', {
      file: fileLabel,
      before: formatBytes(size),
      after: formatBytes((await stat(outPath)).size),
    }),
  );
  return true;
}
