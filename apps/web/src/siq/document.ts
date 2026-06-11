/**
 * Thin wrappers over `@siquesterplus/core` for the editor: create from a
 * template, open a `.siq` Blob, and serialize back to a Blob. All format work
 * lives in core (architecture.md "dependency rules"); this only assembles models.
 */
import {
  createDocument,
  createPackage,
  createQuestion,
  createRound,
  createTheme,
  openDocument,
  RoundTypes,
  saveDocumentToBlob,
  type Round,
  type SiqDocument,
} from '@siquesterplus/core';

export interface TemplateLabels {
  roundName: (n: number) => string;
  finalRoundName: string;
  themeName: (n: number) => string;
}

export interface ClassicTemplateOptions {
  name: string;
  author: string;
  language: string;
  rounds: number;
  themes: number;
  questions: number;
  basePrice: number;
  labels: TemplateLabels;
}

/** A package with the v5 defaults and a single author (or none if blank). */
export function newEmptyDocument(name: string, author: string, language: string): SiqDocument {
  const doc = createDocument(name, author);
  // createDocument always seeds one author from its argument; drop it when blank
  if (author === '') {
    doc.package.info.authors = [];
  }
  doc.package.language = language;
  return doc;
}

/** A filled rounds × themes × questions grid plus a final round (Classic). */
export function newClassicDocument(options: ClassicTemplateOptions): SiqDocument {
  const doc = newEmptyDocument(options.name, options.author, options.language);
  const rounds: Round[] = [];

  for (let r = 0; r < options.rounds; r++) {
    const round = createRound(options.labels.roundName(r + 1));
    for (let t = 0; t < options.themes; t++) {
      const theme = createTheme(options.labels.themeName(t + 1));
      for (let q = 0; q < options.questions; q++) {
        theme.questions.push(createQuestion(options.basePrice * (q + 1)));
      }
      round.themes.push(theme);
    }
    rounds.push(round);
  }

  const final = createRound(options.labels.finalRoundName, RoundTypes.Final);
  for (let t = 0; t < options.themes; t++) {
    const theme = createTheme(options.labels.themeName(t + 1));
    theme.questions.push(createQuestion(0));
    final.themes.push(theme);
  }
  rounds.push(final);

  doc.package.rounds = rounds;
  return doc;
}

export async function openSiqBlob(blob: Blob): Promise<SiqDocument> {
  return openDocument(blob);
}

export async function documentToBlob(doc: SiqDocument): Promise<Blob> {
  return saveDocumentToBlob(doc);
}

/** A safe default file name derived from the package name. */
export function suggestedFileName(name: string): string {
  const trimmed = name.trim();
  const base = trimmed === '' ? 'package' : trimmed.replace(/[\\/:*?"<>|]+/g, '_');
  return base.endsWith('.siq') ? base : `${base}.siq`;
}

export { createPackage };
