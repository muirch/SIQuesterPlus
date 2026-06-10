/**
 * Package size limits and quality-control rules.
 *
 * Ported from si/src/Common/SIPackages/Models/PackageLimits.cs and Models/Quality.cs,
 * plus the editor-level size checks in SIQuester (QDocument.cs).
 */

import { CollectionNames, type MediaCollectionName } from './constants.js';

/** Structural limits applied when reading with truncation enabled (Models/PackageLimits.cs). */
export interface PackageLimits {
  /** Max items in common collections (authors, sources, tags, right/wrong answers). */
  collectionCount: number;
  roundCount: number;
  /** Max themes per round. */
  themeCount: number;
  /** Max questions per theme. */
  questionCount: number;
  /** Max script steps. */
  stepCount: number;
  /** Max parameters per question/step. */
  parameterCount: number;
  /** Max content items per content parameter. */
  contentItemCount: number;
  /** Max length of common text values. */
  textLength: number;
  /** Max length of content item values. */
  contentValueLength: number;
}

/** Default limits used by the SIGame server (C# property initializers). */
export const DEFAULT_PACKAGE_LIMITS: Readonly<PackageLimits> = {
  collectionCount: 10,
  roundCount: 50,
  themeCount: 30,
  questionCount: 30,
  stepCount: 30,
  parameterCount: 30,
  contentItemCount: 30,
  textLength: 350,
  contentValueLength: 1500,
};

/** Per-file size caps in MB for quality-controlled packages (Models/Quality.cs). */
export const QUALITY_FILE_SIZE_MB: Readonly<Record<MediaCollectionName, number>> = {
  [CollectionNames.Images]: 1,
  [CollectionNames.Audio]: 5,
  [CollectionNames.Video]: 10,
  [CollectionNames.Html]: 10,
};

/** Allowed file extensions for quality-controlled packages (Models/Quality.cs). */
export const QUALITY_FILE_EXTENSIONS: Readonly<Record<MediaCollectionName, readonly string[]>> = {
  [CollectionNames.Images]: ['.jpg', '.jpe', '.jpeg', '.png', '.gif', '.webp', '.avif'],
  [CollectionNames.Audio]: ['.mp3', '.opus'],
  [CollectionNames.Video]: ['.mp4'],
  [CollectionNames.Html]: ['.html'],
};

/** Max total size of a quality-controlled package (SIQuester QDocument.cs). */
export const QUALITY_MAX_PACKAGE_SIZE_MB = 150;

/** Size at which the original editor warns for regular packages (SIQuester QDocument.cs). */
export const RECOMMENDED_MAX_PACKAGE_SIZE_MB = 100;

/** Zero-byte zip entry whose presence marks a quality-controlled package. */
export const QUALITY_MARKER_ENTRY = 'quality.marker';
