/**
 * Structure editing: round/theme/question create, duplicate, delete, reorder.
 * Each goes through `editPackage` (one undoable commit) and moves the selection
 * to the natural target so the tree and editor stay in sync.
 */
import {
  createQuestion,
  createRound,
  createTheme,
  type SiqPackage,
  type Theme,
} from '@siquesterplus/core';

import i18n from '../i18n/index.js';
import type { Selection } from './selection.js';
import { useEditor } from './store.js';

function edit(recipe: (pkg: SiqPackage) => void, selection: Selection): void {
  useEditor.getState().editPackage(recipe, selection);
}

const DEFAULT_QUESTION_PRICE = 100;

function nextQuestionPrice(theme: Theme): number {
  const prices = theme.questions.map((q) => q.price).filter((p) => p > 0);
  if (prices.length === 0) return DEFAULT_QUESTION_PRICE;
  const max = Math.max(...prices);
  const step = prices.length >= 2 ? (max - Math.min(...prices)) / (prices.length - 1) : max;
  return max + (step > 0 ? step : DEFAULT_QUESTION_PRICE);
}

function move(items: unknown[], index: number, delta: number): void {
  const target = index + delta;
  if (target < 0 || target >= items.length) return;
  const [item] = items.splice(index, 1);
  items.splice(target, 0, item);
}

// --- rounds ---

export function addRound(): void {
  edit(
    (pkg) => {
      pkg.rounds.push(createRound(i18n.t('newPkg.roundName', { number: pkg.rounds.length + 1 })));
    },
    { kind: 'round', round: useEditor.getState().doc?.package.rounds.length ?? 0 },
  );
}

export function cloneRound(round: number): void {
  edit(
    (pkg) => {
      const copy = structuredClone(pkg.rounds[round]);
      if (copy !== undefined) pkg.rounds.splice(round + 1, 0, copy);
    },
    { kind: 'round', round: round + 1 },
  );
}

export function deleteRound(round: number): void {
  const remaining = (useEditor.getState().doc?.package.rounds.length ?? 1) - 1;
  const selection: Selection =
    remaining <= 0 ? { kind: 'package' } : { kind: 'round', round: Math.min(round, remaining - 1) };
  edit((pkg) => {
    pkg.rounds.splice(round, 1);
  }, selection);
}

export function moveRound(round: number, delta: number): void {
  const target = clampMove(useEditor.getState().doc?.package.rounds.length ?? 0, round, delta);
  edit(
    (pkg) => {
      move(pkg.rounds, round, delta);
    },
    { kind: 'round', round: target },
  );
}

// --- themes ---

export function addTheme(round: number): void {
  const count = useEditor.getState().doc?.package.rounds[round]?.themes.length ?? 0;
  edit(
    (pkg) => {
      pkg.rounds[round]?.themes.push(
        createTheme(i18n.t('newPkg.themeName', { number: count + 1 })),
      );
    },
    { kind: 'theme', round, theme: count },
  );
}

export function cloneTheme(round: number, theme: number): void {
  edit(
    (pkg) => {
      const themes = pkg.rounds[round]?.themes;
      if (themes === undefined) return;
      const copy = structuredClone(themes[theme]);
      if (copy !== undefined) themes.splice(theme + 1, 0, copy);
    },
    { kind: 'theme', round, theme: theme + 1 },
  );
}

export function deleteTheme(round: number, theme: number): void {
  const remaining = (useEditor.getState().doc?.package.rounds[round]?.themes.length ?? 1) - 1;
  const selection: Selection =
    remaining <= 0
      ? { kind: 'round', round }
      : { kind: 'theme', round, theme: Math.min(theme, remaining - 1) };
  edit((pkg) => {
    pkg.rounds[round]?.themes.splice(theme, 1);
  }, selection);
}

export function moveTheme(round: number, theme: number, delta: number): void {
  const themes = useEditor.getState().doc?.package.rounds[round]?.themes ?? [];
  const target = clampMove(themes.length, theme, delta);
  edit(
    (pkg) => {
      const list = pkg.rounds[round]?.themes;
      if (list !== undefined) move(list, theme, delta);
    },
    { kind: 'theme', round, theme: target },
  );
}

// --- questions ---

export function addQuestion(round: number, theme: number): void {
  const themeModel = useEditor.getState().doc?.package.rounds[round]?.themes[theme];
  const count = themeModel?.questions.length ?? 0;
  const price = themeModel === undefined ? DEFAULT_QUESTION_PRICE : nextQuestionPrice(themeModel);
  edit(
    (pkg) => {
      pkg.rounds[round]?.themes[theme]?.questions.push(createQuestion(price));
    },
    { kind: 'question', round, theme, question: count },
  );
}

export function cloneQuestion(round: number, theme: number, question: number): void {
  edit(
    (pkg) => {
      const questions = pkg.rounds[round]?.themes[theme]?.questions;
      if (questions === undefined) return;
      const copy = structuredClone(questions[question]);
      if (copy !== undefined) questions.splice(question + 1, 0, copy);
    },
    { kind: 'question', round, theme, question: question + 1 },
  );
}

export function deleteQuestion(round: number, theme: number, question: number): void {
  const remaining =
    (useEditor.getState().doc?.package.rounds[round]?.themes[theme]?.questions.length ?? 1) - 1;
  const selection: Selection =
    remaining <= 0
      ? { kind: 'theme', round, theme }
      : { kind: 'question', round, theme, question: Math.min(question, remaining - 1) };
  edit((pkg) => {
    pkg.rounds[round]?.themes[theme]?.questions.splice(question, 1);
  }, selection);
}

export function moveQuestion(round: number, theme: number, question: number, delta: number): void {
  const questions = useEditor.getState().doc?.package.rounds[round]?.themes[theme]?.questions ?? [];
  const target = clampMove(questions.length, question, delta);
  edit(
    (pkg) => {
      const list = pkg.rounds[round]?.themes[theme]?.questions;
      if (list !== undefined) move(list, question, delta);
    },
    { kind: 'question', round, theme, question: target },
  );
}

function clampMove(length: number, index: number, delta: number): number {
  const target = index + delta;
  return target < 0 || target >= length ? index : target;
}
