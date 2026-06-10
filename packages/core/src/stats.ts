/**
 * Package statistics: structure counts, question types, media sizes, hash
 * coverage. Read-only over a document; media data itself is never touched
 * (sizes come from the zip central directory).
 */

import {
  listFiles,
  MEDIA_COLLECTIONS,
  mediaFileSize,
  type MediaCollection,
  type SiqDocument,
} from './document/document.js';
import { fileHashKey } from './document/hashes.js';

export interface MediaCollectionStats {
  fileCount: number;
  /** Sum of uncompressed sizes; files with unknown size count as 0. */
  totalBytes: number;
  /** Files that already carry a hash in `<files>`. */
  hashedCount: number;
}

export interface PackageStats {
  roundCount: number;
  themeCount: number;
  questionCount: number;
  /** Question counts by type name; the default type is keyed `''`. */
  questionsByType: Record<string, number>;
  media: Record<MediaCollection, MediaCollectionStats>;
}

export function packageStats(doc: SiqDocument): PackageStats {
  const pkg = doc.package;

  let themeCount = 0;
  let questionCount = 0;
  const questionsByType: Record<string, number> = {};

  for (const round of pkg.rounds) {
    themeCount += round.themes.length;

    for (const theme of round.themes) {
      questionCount += theme.questions.length;

      for (const question of theme.questions) {
        questionsByType[question.typeName] = (questionsByType[question.typeName] ?? 0) + 1;
      }
    }
  }

  const media = {} as Record<MediaCollection, MediaCollectionStats>;

  for (const collection of MEDIA_COLLECTIONS) {
    const names = listFiles(doc, collection);
    let totalBytes = 0;
    let hashedCount = 0;

    for (const name of names) {
      totalBytes += mediaFileSize(doc, collection, name) ?? 0;

      if (doc.fileHashes.has(fileHashKey(collection, name))) {
        hashedCount += 1;
      }
    }

    media[collection] = { fileCount: names.length, totalBytes, hashedCount };
  }

  return {
    roundCount: pkg.rounds.length,
    themeCount,
    questionCount,
    questionsByType,
    media,
  };
}
