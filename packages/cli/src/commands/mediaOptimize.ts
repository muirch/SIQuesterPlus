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
  getFile,
  getFileExtension,
  hasMediaFile,
  listFiles,
  mediaFileSize,
  openDocument,
  QUALITY_FILE_EXTENSIONS,
  QUALITY_FILE_SIZE_MB,
  removeFile,
  type MediaCollection,
  type SiqDocument,
  type StepParameters,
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

/** Per-collection target extension and ffmpeg argument ladder. */
const PLANS: Partial<Record<MediaCollection, { ext: string; attempts: string[][] }>> = {
  Images: {
    ext: '.webp',
    attempts: [
      ['-vf', 'scale=min(1600\\,iw):-2', '-quality', '80'],
      ['-vf', 'scale=min(1600\\,iw):-2', '-quality', '60'],
      ['-vf', 'scale=min(1280\\,iw):-2', '-quality', '45'],
      ['-vf', 'scale=min(800\\,iw):-2', '-quality', '30'],
    ],
  },
  Audio: {
    ext: '.opus',
    attempts: [
      ['-c:a', 'libopus', '-b:a', '96k'],
      ['-c:a', 'libopus', '-b:a', '64k'],
      ['-c:a', 'libopus', '-b:a', '32k'],
    ],
  },
  Video: {
    ext: '.mp4',
    attempts: [
      [
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        '28',
        '-vf',
        'scale=min(1280\\,iw):-2',
        '-c:a',
        'aac',
        '-b:a',
        '96k',
        '-movflags',
        '+faststart',
      ],
      [
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        '33',
        '-vf',
        'scale=min(960\\,iw):-2',
        '-c:a',
        'aac',
        '-b:a',
        '64k',
        '-movflags',
        '+faststart',
      ],
      [
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        '38',
        '-vf',
        'scale=min(640\\,iw):-2',
        '-c:a',
        'aac',
        '-b:a',
        '48k',
        '-movflags',
        '+faststart',
      ],
    ],
  },
};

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
        for (const [collection, plan] of Object.entries(PLANS) as [
          MediaCollection,
          (typeof PLANS)[MediaCollection],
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
  plan: NonNullable<(typeof PLANS)[MediaCollection]>,
  name: string,
  binary: string,
  workDir: string,
): Promise<boolean> {
  const { t, io } = ctx;
  const maxBytes = QUALITY_FILE_SIZE_MB[collection] * 1024 * 1024;
  const size = mediaFileSize(doc, collection, name);
  const extension = getFileExtension(name);
  const allowed = QUALITY_FILE_EXTENSIONS[collection];

  if (size === undefined || size === 0) {
    return false;
  }

  if (size <= maxBytes && allowed.includes(extension)) {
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
    updateMediaReferences(doc, collection, name, newName);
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

/** `photo.png` → `photo.webp`, avoiding collisions with existing files. */
function replacementName(
  doc: SiqDocument,
  collection: MediaCollection,
  name: string,
  ext: string,
): string {
  const extension = getFileExtension(name);
  const base = extension === '' ? name : name.slice(0, -extension.length);

  if (extension === ext) {
    return name;
  }

  let candidate = `${base}${ext}`;
  let suffix = 1;

  while (hasMediaFile(doc, collection, candidate)) {
    candidate = `${base}-${String(suffix)}${ext}`;
    suffix += 1;
  }

  return candidate;
}

/** Rewrites every reference to a renamed media file (content items + logo). */
function updateMediaReferences(
  doc: SiqDocument,
  collection: MediaCollection,
  oldName: string,
  newName: string,
): void {
  const pkg = doc.package;

  if (collection === 'Images') {
    if (pkg.logo === `@${oldName}`) {
      pkg.logo = `@${newName}`;
    } else if (pkg.logo === oldName) {
      pkg.logo = newName;
    }
  }

  const typeForCollection: Record<string, string> = {
    Images: 'image',
    Audio: 'audio',
    Video: 'video',
    Html: 'html',
  };
  const contentType = typeForCollection[collection];

  const visitParameters = (parameters: StepParameters): void => {
    for (const param of parameters.values()) {
      for (const item of param.contentValue ?? []) {
        if (item.isRef && item.type === contentType && item.value === oldName) {
          item.value = newName;
        }
      }

      if (param.groupValue !== undefined) {
        visitParameters(param.groupValue);
      }
    }
  };

  for (const round of pkg.rounds) {
    for (const theme of round.themes) {
      for (const question of theme.questions) {
        visitParameters(question.parameters);

        for (const step of question.script?.steps ?? []) {
          visitParameters(step.parameters);
        }
      }
    }
  }
}
