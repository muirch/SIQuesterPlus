/**
 * Convenience wrappers around `editPackage` that navigate to a node by index
 * before applying the recipe. Each call is one undoable commit.
 */
import type { Question, Round, SiqPackage, Theme } from '@siquesterplus/core';

import { useEditor } from './store.js';

export function editPackageMeta(recipe: (pkg: SiqPackage) => void): void {
  useEditor.getState().editPackage(recipe);
}

export function editRound(round: number, recipe: (round: Round) => void): void {
  useEditor.getState().editPackage((pkg) => {
    const target = pkg.rounds[round];
    if (target !== undefined) recipe(target);
  });
}

export function editTheme(round: number, theme: number, recipe: (theme: Theme) => void): void {
  useEditor.getState().editPackage((pkg) => {
    const target = pkg.rounds[round]?.themes[theme];
    if (target !== undefined) recipe(target);
  });
}

export function editQuestion(
  round: number,
  theme: number,
  question: number,
  recipe: (question: Question) => void,
): void {
  useEditor.getState().editPackage((pkg) => {
    const target = pkg.rounds[round]?.themes[theme]?.questions[question];
    if (target !== undefined) recipe(target);
  });
}
