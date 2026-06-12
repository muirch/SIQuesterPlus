export { escapeUriString, unescapeDataString } from './zip/escape.js';
export * from './model/constants.js';
export * from './model/limits.js';
export * from './model/types.js';
export * from './model/factory.js';
export { parseNumberSet, formatNumberSet } from './model/numberSet.js';
export { parseDuration, formatDuration } from './xml/duration.js';
export { writeContentXml } from './xml/writeContentXml.js';
export {
  readContentXml,
  UnsupportedPackageVersionError,
  type ReadContentXmlOptions,
  type ReadContentXmlResult,
} from './xml/readContentXml.js';
export { readAuthorsXml, readSourcesXml } from './xml/readTextsXml.js';
export { upgradePackage, mergeTextsIntoGlobal } from './upgrade/upgradePackage.js';
export { upgradeQuestion } from './upgrade/upgradeQuestion.js';
export type { Atom, LegacyQuestion } from './upgrade/legacy.js';
export { SiqContainer, CONTENT_XML_ENTRY, type SiqEntryInfo } from './zip/container.js';
export { writeZip, ZIP_METHOD_STORE, type SaveEntry, type SaveEntrySource } from './zip/writer.js';
export {
  addFile,
  closeDocument,
  createDocument,
  ensureFileHashes,
  getFile,
  listFiles,
  MEDIA_COLLECTIONS,
  openDocument,
  removeFile,
  renameFile,
  saveDocument,
  saveDocumentToBlob,
  type MediaCollection,
  type SiqDocument,
} from './document/document.js';
export { sha256HexUpper, fileHashKey } from './document/hashes.js';
export { hasMediaFile, mediaFileSize, getFileExtension } from './document/document.js';
export {
  updateMediaReferences,
  pickReplacementName,
  replacementName,
} from './document/mediaRefs.js';
export {
  FFMPEG_OPTIMIZE_PLANS,
  IMAGE_OPTIMIZE_LADDER,
  needsMediaOptimization,
  qualityMaxBytes,
  type ImageLadderStep,
  type OptimizePlan,
} from './document/optimizePlans.js';
export { validatePackage, type ValidationIssue, type ValidationSeverity } from './validate.js';
export { packageStats, type PackageStats, type MediaCollectionStats } from './stats.js';
