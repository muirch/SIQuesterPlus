/**
 * "Optimize package" orchestrator: the browser mirror of `siq media optimize`.
 * Walks every collection with the shared core skip predicate, processes ONE
 * file at a time (the memory rule: only the file in flight plus its ≤-cap
 * result are ever held), and returns the planned replacements without touching
 * the document — the caller applies them in a single replaceMediaFiles commit.
 *
 * Executors are injected: the browser wires canvas + ffmpeg.wasm, tests wire
 * fakes (or native ffmpeg in the integration test).
 */
import {
  FFMPEG_OPTIMIZE_PLANS,
  getFile,
  getFileExtension,
  hasMediaFile,
  IMAGE_OPTIMIZE_LADDER,
  listFiles,
  MEDIA_COLLECTIONS,
  mediaFileSize,
  needsMediaOptimization,
  pickReplacementName,
  qualityMaxBytes,
  type ImageLadderStep,
  type MediaCollection,
  type OptimizePlan,
  type SiqDocument,
} from '@siquesterplus/core';

import type { MediaReplacement } from '../state/store.js';
import type { TranscodeFn } from './trim.js';

export interface OptimizeExecutors {
  transcodeAV: TranscodeFn;
  compressImage: (
    input: Blob,
    ladder: readonly ImageLadderStep[],
    maxBytes: number,
  ) => Promise<Blob | null>;
}

export interface OptimizeCandidate {
  collection: MediaCollection;
  name: string;
  size: number;
  targetExt: string;
}

/** Files the optimizer would touch (the core skip predicate, CLI parity). */
export function scanOptimizeCandidates(doc: SiqDocument): OptimizeCandidate[] {
  const candidates: OptimizeCandidate[] = [];

  for (const collection of MEDIA_COLLECTIONS) {
    const plan = FFMPEG_OPTIMIZE_PLANS[collection];
    if (plan === undefined) continue;

    for (const name of listFiles(doc, collection)) {
      if (needsMediaOptimization(doc, collection, name)) {
        candidates.push({
          collection,
          name,
          size: mediaFileSize(doc, collection, name) ?? 0,
          targetExt: plan.ext,
        });
      }
    }
  }

  return candidates;
}

export interface OptimizeProgress {
  /** 0-based index among the candidates. */
  index: number;
  total: number;
  collection: MediaCollection;
  name: string;
  /** Within-file transcode progress, 0..1. */
  ratio: number;
}

export interface OptimizeReport {
  /** What to feed replaceMediaFiles. */
  replacements: MediaReplacement[];
  converted: {
    collection: MediaCollection;
    name: string;
    newName: string;
    before: number;
    after: number;
  }[];
  failed: {
    collection: MediaCollection;
    name: string;
    /** `cap`: even the lowest rung is too large; `error`: an executor threw. */
    reason: 'cap' | 'error';
    message?: string;
  }[];
}

export interface OptimizeOptions {
  onProgress?: (progress: OptimizeProgress) => void;
  signal?: AbortSignal;
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

export async function runOptimization(
  doc: SiqDocument,
  executors: OptimizeExecutors,
  options: OptimizeOptions = {},
): Promise<OptimizeReport> {
  const candidates = scanOptimizeCandidates(doc);
  /** New names planned this run, keyed `Collection/name` (collision safety). */
  const planned = new Set<string>();
  const report: OptimizeReport = { replacements: [], converted: [], failed: [] };

  for (const [index, candidate] of candidates.entries()) {
    if (options.signal?.aborted === true) {
      throw new DOMException('Optimization was aborted.', 'AbortError');
    }

    const { collection, name } = candidate;
    const plan = FFMPEG_OPTIMIZE_PLANS[collection];
    if (plan === undefined) continue;

    const emit = (ratio: number): void => {
      options.onProgress?.({ index, total: candidates.length, collection, name, ratio });
    };
    emit(0);

    const data = await getFile(doc, collection, name);
    if (data === null) continue;

    let output: Blob | null;

    try {
      // canvas handles images fast and without the 31 MB core — except GIFs,
      // which go through ffmpeg so animations survive (CLI parity)
      output =
        collection === 'Images' && getFileExtension(name) !== '.gif'
          ? await executors.compressImage(data, IMAGE_OPTIMIZE_LADDER, qualityMaxBytes(collection))
          : await transcodeLadder(executors.transcodeAV, data, name, plan, collection, emit);
    } catch (error) {
      if (isAbortError(error)) throw error;
      report.failed.push({
        collection,
        name,
        reason: 'error',
        message: error instanceof Error ? error.message : String(error),
      });
      continue;
    }

    if (output === null) {
      report.failed.push({ collection, name, reason: 'cap' });
      continue;
    }

    const newName = pickReplacementName(
      name,
      plan.ext,
      (cand) => hasMediaFile(doc, collection, cand) || planned.has(`${collection}/${cand}`),
    );
    planned.add(`${collection}/${newName}`);
    report.replacements.push({ collection, oldName: name, newName, data: output });
    report.converted.push({
      collection,
      name,
      newName,
      before: candidate.size,
      after: output.size,
    });
    emit(1);
  }

  return report;
}

async function transcodeLadder(
  transcodeAV: TranscodeFn,
  input: Blob,
  name: string,
  plan: OptimizePlan,
  collection: MediaCollection,
  onProgress: (ratio: number) => void,
): Promise<Blob | null> {
  const maxBytes = qualityMaxBytes(collection);

  for (const attempt of plan.attempts) {
    const blob = await transcodeAV(input, getFileExtension(name), attempt, plan.ext, onProgress);

    if (blob.size <= maxBytes) {
      return blob;
    }
  }

  return null;
}
