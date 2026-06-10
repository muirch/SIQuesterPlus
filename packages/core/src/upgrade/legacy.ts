/**
 * Transient v4 data captured during read and consumed by the upgrade
 * (Atom.cs, Scenario.cs, QuestionType.cs — all `[Obsolete]` upstream).
 */

import type { Question } from '../model/types.js';

/** A v4 scenario atom (Atom.cs). */
export interface Atom {
  /** Atom type (Core/AtomTypes.cs); default `text`. */
  type: string;
  /** Duration in seconds; `-1` = "do not wait for finish". */
  time: number;
  text: string;
}

/** A question as read from XML, with v4 leftovers that the upgrade erases. */
export interface LegacyQuestion extends Question {
  /** `<type name="...">`; absent in v4 means `simple` (QuestionType ctor). */
  legacyTypeName?: string;
  /** `<type>` params; first occurrence wins (QuestionType indexer). */
  legacyTypeParams?: Map<string, string>;
  /** `<scenario>` atoms. */
  scenario?: Atom[];
}

/** `IsLink` (Atom.cs): the text references a media file. */
export function isAtomLink(text: string): boolean {
  return text.length > 0 && text.startsWith('@');
}

/** `ExtractLink` (Core/LinkExtensions.cs, no tail): strip the `@` prefix. */
export function extractLink(value: string): string {
  return value.length < 2 || !value.startsWith('@') ? '' : value.slice(1);
}
