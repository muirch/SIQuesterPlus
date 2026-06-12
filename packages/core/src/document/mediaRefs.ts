/**
 * Media reference maintenance: rewriting every model reference to a renamed
 * media file, and picking collision-free replacement names when a transcode
 * changes the extension. Shared by the CLI optimizer and the web editor.
 */

import { contentTypeForCollectionName } from '../model/constants.js';
import type { SiqPackage, StepParameters } from '../model/types.js';
import {
  getFileExtension,
  hasMediaFile,
  type MediaCollection,
  type SiqDocument,
} from './document.js';

/** Rewrites every reference to a renamed media file (content items + logo). */
export function updateMediaReferences(
  pkg: SiqPackage,
  collection: MediaCollection,
  oldName: string,
  newName: string,
): void {
  if (collection === 'Images') {
    if (pkg.logo === `@${oldName}`) {
      pkg.logo = `@${newName}`;
    } else if (pkg.logo === oldName) {
      pkg.logo = newName;
    }
  }

  const contentType = contentTypeForCollectionName(collection);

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

/**
 * `photo.png` → `photo.webp`, avoiding collisions via the injected predicate
 * (`-1`/`-2`… suffixes). Returns the name unchanged when the extension already
 * matches.
 */
export function pickReplacementName(
  name: string,
  ext: string,
  isTaken: (candidate: string) => boolean,
): string {
  const extension = getFileExtension(name);
  const base = extension === '' ? name : name.slice(0, -extension.length);

  if (extension === ext) {
    return name;
  }

  let candidate = `${base}${ext}`;
  let suffix = 1;

  while (isTaken(candidate)) {
    candidate = `${base}-${String(suffix)}${ext}`;
    suffix += 1;
  }

  return candidate;
}

/** `pickReplacementName` against the files that exist in a document. */
export function replacementName(
  doc: SiqDocument,
  collection: MediaCollection,
  name: string,
  ext: string,
): string {
  return pickReplacementName(name, ext, (candidate) => hasMediaFile(doc, collection, candidate));
}
