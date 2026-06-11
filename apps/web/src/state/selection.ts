/** What the editor's main pane is focused on. */
import type { MediaCollection } from '@siquesterplus/core';

export type Selection =
  | { kind: 'package' }
  | { kind: 'round'; round: number }
  | { kind: 'theme'; round: number; theme: number }
  | { kind: 'question'; round: number; theme: number; question: number }
  | { kind: 'media'; collection: MediaCollection }
  | { kind: 'validation' };

export const PACKAGE_SELECTION: Selection = { kind: 'package' };

/** Re-clamps a selection after a structural edit so it never points past the end. */
export function clampSelection(
  selection: Selection,
  rounds: readonly { themes: readonly { questions: readonly unknown[] }[] }[],
): Selection {
  if (
    selection.kind === 'package' ||
    selection.kind === 'media' ||
    selection.kind === 'validation'
  ) {
    return selection;
  }

  if (rounds.length === 0) {
    return PACKAGE_SELECTION;
  }

  const round = Math.min(selection.round, rounds.length - 1);
  const themes = rounds[round]?.themes ?? [];

  if (selection.kind === 'round') {
    return { kind: 'round', round };
  }

  if (themes.length === 0) {
    return { kind: 'round', round };
  }

  const theme = Math.min(selection.theme, themes.length - 1);

  if (selection.kind === 'theme') {
    return { kind: 'theme', round, theme };
  }

  const questions = themes[theme]?.questions ?? [];

  if (questions.length === 0) {
    return { kind: 'theme', round, theme };
  }

  const question = Math.min(selection.question, questions.length - 1);
  return { kind: 'question', round, theme, question };
}
