/**
 * Semantic package validation (lint). Never a hard gate on read (ADR-006/008):
 * the reader accepts everything tolerable; this reports problems instead.
 *
 * Checks: broken media references (incl. the logo), orphaned media files,
 * structural basics, PackageLimits overruns (Models/PackageLimits.cs — the C#
 * server truncates on read; we surface warnings), and quality-control rules
 * (Models/Quality.cs) when the package declares `quality.marker`.
 */

import {
  getFileExtension,
  hasMediaFile,
  listFiles,
  MEDIA_COLLECTIONS,
  mediaFileSize,
  type MediaCollection,
  type SiqDocument,
} from './document/document.js';
import { collectionNameForContentType } from './model/constants.js';
import {
  DEFAULT_PACKAGE_LIMITS,
  QUALITY_FILE_EXTENSIONS,
  QUALITY_FILE_SIZE_MB,
} from './model/limits.js';
import type { ContentItem, Question, StepParameters } from './model/types.js';
import { extractLink } from './upgrade/legacy.js';

export type ValidationSeverity = 'error' | 'warning';

export interface ValidationIssue {
  severity: ValidationSeverity;
  /** Stable machine-readable code, e.g. `broken-media-ref`. */
  code: string;
  /** Human-readable location, e.g. `rounds[0].themes[2].questions[1]`. */
  path: string;
  message: string;
}

/** A media reference found in the package: collection + logical file name. */
interface MediaRef {
  collection: MediaCollection;
  name: string;
  path: string;
}

export function validatePackage(doc: SiqDocument): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const refs = collectMediaRefs(doc);

  checkBrokenRefs(doc, refs, issues);
  checkOrphanedMedia(doc, refs, issues);
  checkStructure(doc, issues);
  checkLimits(doc, issues);

  if (doc.package.hasQualityControl) {
    checkQuality(doc, issues);
  }

  return issues;
}

function collectMediaRefs(doc: SiqDocument): MediaRef[] {
  const refs: MediaRef[] = [];
  const pkg = doc.package;

  const logoLink = extractLink(pkg.logo);

  if (logoLink !== '') {
    refs.push({ collection: 'Images', name: logoLink, path: 'logo' });
  }

  pkg.rounds.forEach((round, r) => {
    round.themes.forEach((theme, t) => {
      theme.questions.forEach((question, q) => {
        const path = `rounds[${String(r)}].themes[${String(t)}].questions[${String(q)}]`;
        collectQuestionRefs(question, path, refs);
      });
    });
  });

  return refs;
}

function collectQuestionRefs(question: Question, path: string, refs: MediaRef[]): void {
  collectParameterRefs(question.parameters, path, refs);

  for (const step of question.script?.steps ?? []) {
    collectParameterRefs(step.parameters, path, refs);
  }
}

function collectParameterRefs(parameters: StepParameters, path: string, refs: MediaRef[]): void {
  for (const param of parameters.values()) {
    for (const item of param.contentValue ?? []) {
      const ref = contentItemRef(item, path);
      if (ref !== undefined) refs.push(ref);
    }

    if (param.groupValue !== undefined) {
      collectParameterRefs(param.groupValue, path, refs);
    }
  }
}

function contentItemRef(item: ContentItem, path: string): MediaRef | undefined {
  if (!item.isRef) {
    return undefined;
  }

  const collection = collectionNameForContentType(item.type);
  return collection === undefined ? undefined : { collection, name: item.value, path };
}

function checkBrokenRefs(doc: SiqDocument, refs: MediaRef[], issues: ValidationIssue[]): void {
  for (const ref of refs) {
    if (!hasMediaFile(doc, ref.collection, ref.name)) {
      issues.push({
        severity: 'error',
        code: 'broken-media-ref',
        path: ref.path,
        message: `Referenced file "${ref.name}" is missing from ${ref.collection}`,
      });
    }
  }
}

function checkOrphanedMedia(doc: SiqDocument, refs: MediaRef[], issues: ValidationIssue[]): void {
  const referenced = new Set(refs.map((ref) => `${ref.collection}/${ref.name}`));

  for (const collection of MEDIA_COLLECTIONS) {
    for (const name of listFiles(doc, collection)) {
      if (!referenced.has(`${collection}/${name}`)) {
        issues.push({
          severity: 'warning',
          code: 'orphaned-media',
          path: `${collection}/${name}`,
          message: `File "${name}" in ${collection} is not referenced by any question or the logo`,
        });
      }
    }
  }
}

function checkStructure(doc: SiqDocument, issues: ValidationIssue[]): void {
  const pkg = doc.package;

  if (pkg.name.trim() === '') {
    issues.push({
      severity: 'warning',
      code: 'empty-package-name',
      path: 'name',
      message: 'Package has no name',
    });
  }

  pkg.rounds.forEach((round, r) => {
    round.themes.forEach((theme, t) => {
      theme.questions.forEach((question, q) => {
        const path = `rounds[${String(r)}].themes[${String(t)}].questions[${String(q)}]`;

        if (question.price === -1) {
          return; // explicitly empty question
        }

        if (question.right.every((answer) => answer.trim() === '')) {
          issues.push({
            severity: 'warning',
            code: 'no-right-answer',
            path,
            message: 'Question has no non-empty right answer',
          });
        }

        if (!question.parameters.has('question') && question.script === undefined) {
          issues.push({
            severity: 'warning',
            code: 'no-question-content',
            path,
            message: 'Question has neither a question parameter nor a script',
          });
        }
      });
    });
  });
}

function checkLimits(doc: SiqDocument, issues: ValidationIssue[]): void {
  const limits = DEFAULT_PACKAGE_LIMITS;
  const pkg = doc.package;

  if (pkg.rounds.length > limits.roundCount) {
    issues.push({
      severity: 'warning',
      code: 'limit-rounds',
      path: 'rounds',
      message: `Package has ${String(pkg.rounds.length)} rounds; servers may truncate to ${String(limits.roundCount)}`,
    });
  }

  pkg.rounds.forEach((round, r) => {
    if (round.themes.length > limits.themeCount) {
      issues.push({
        severity: 'warning',
        code: 'limit-themes',
        path: `rounds[${String(r)}]`,
        message: `Round has ${String(round.themes.length)} themes; servers may truncate to ${String(limits.themeCount)}`,
      });
    }

    round.themes.forEach((theme, t) => {
      if (theme.questions.length > limits.questionCount) {
        issues.push({
          severity: 'warning',
          code: 'limit-questions',
          path: `rounds[${String(r)}].themes[${String(t)}]`,
          message: `Theme has ${String(theme.questions.length)} questions; servers may truncate to ${String(limits.questionCount)}`,
        });
      }
    });
  });
}

function checkQuality(doc: SiqDocument, issues: ValidationIssue[]): void {
  for (const collection of MEDIA_COLLECTIONS) {
    const allowed = QUALITY_FILE_EXTENSIONS[collection];
    const maxBytes = QUALITY_FILE_SIZE_MB[collection] * 1024 * 1024;

    for (const name of listFiles(doc, collection)) {
      const extension = getFileExtension(name);

      if (!allowed.includes(extension)) {
        issues.push({
          severity: 'error',
          code: 'quality-extension',
          path: `${collection}/${name}`,
          message: `Extension "${extension}" is not allowed in quality-controlled ${collection} (${allowed.join(', ')})`,
        });
      }

      const size = mediaFileSize(doc, collection, name);

      if (size !== undefined && size > maxBytes) {
        issues.push({
          severity: 'error',
          code: 'quality-file-size',
          path: `${collection}/${name}`,
          message: `File is ${String(size)} bytes; quality-controlled ${collection} allows at most ${String(maxBytes)}`,
        });
      }
    }
  }
}
