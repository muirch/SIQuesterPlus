/**
 * Read/write helpers for a Question's well-known `params` (siq-format.md §3.3).
 * All mutating helpers run inside a package-edit mutator (store.ts) on a cloned
 * model. They never reorder existing entries (CLAUDE.md: params insertion order
 * is the serialization order); `Map.set` on an existing key keeps its position.
 */
import {
  QuestionParameterNames,
  QuestionTypes,
  StepParameterTypes,
  type ContentItem,
  type NumberSet,
  type Question,
  type StepParameter,
  type StepParameters,
} from '@siquesterplus/core';

const P = QuestionParameterNames;

// --- simple params ---

export function getSimpleParam(question: Question, name: string): string | undefined {
  const param = question.parameters.get(name);
  return param?.type === StepParameterTypes.Simple ? param.simpleValue : undefined;
}

export function setSimpleParam(question: Question, name: string, value: string): void {
  if (value === '') {
    question.parameters.delete(name);
    return;
  }
  question.parameters.set(name, {
    type: StepParameterTypes.Simple,
    isRef: false,
    simpleValue: value,
  });
}

// --- content params (question body, answer screen) ---

export function getContentItems(question: Question, name: string): ContentItem[] {
  const param = question.parameters.get(name);
  return param?.type === StepParameterTypes.Content ? (param.contentValue ?? []) : [];
}

export function setContentItems(question: Question, name: string, items: ContentItem[]): void {
  if (items.length === 0) {
    // an empty answer screen is dropped; an empty question body is kept as an
    // empty content param so the question still declares one
    if (name === P.Answer) {
      question.parameters.delete(name);
      return;
    }
  }
  question.parameters.set(name, {
    type: StepParameterTypes.Content,
    isRef: false,
    simpleValue: '',
    contentValue: items,
  });
}

export function hasParam(question: Question, name: string): boolean {
  return question.parameters.has(name);
}

export function deleteParam(question: Question, name: string): void {
  question.parameters.delete(name);
}

// --- numberSet param (stake / secret price range) ---

export function getNumberSetParam(question: Question, name: string): NumberSet | undefined {
  const param = question.parameters.get(name);
  return param?.type === StepParameterTypes.NumberSet ? param.numberSetValue : undefined;
}

export function setNumberSetParam(question: Question, name: string, value: NumberSet): void {
  question.parameters.set(name, {
    type: StepParameterTypes.NumberSet,
    isRef: false,
    simpleValue: '',
    numberSetValue: value,
  });
}

// --- answer options (group of content params, labelled A, B, …) ---

export interface AnswerOption {
  label: string;
  items: ContentItem[];
}

export function getAnswerOptions(question: Question): AnswerOption[] {
  const param = question.parameters.get(P.AnswerOptions);
  if (param?.type !== StepParameterTypes.Group || param.groupValue === undefined) {
    return [];
  }
  const options: AnswerOption[] = [];
  for (const [label, member] of param.groupValue) {
    options.push({ label, items: member.contentValue ?? [] });
  }
  return options;
}

export function setAnswerOptions(question: Question, options: AnswerOption[]): void {
  if (options.length === 0) {
    question.parameters.delete(P.AnswerOptions);
    return;
  }
  const group: StepParameters = new Map();
  for (const option of options) {
    group.set(option.label, {
      type: StepParameterTypes.Content,
      isRef: false,
      simpleValue: '',
      contentValue: option.items,
    });
  }
  question.parameters.set(P.AnswerOptions, {
    type: StepParameterTypes.Group,
    isRef: false,
    simpleValue: '',
    groupValue: group,
  });
}

/** The next option label: A, B, …, Z, then AA. */
export function nextOptionLabel(existing: readonly AnswerOption[]): string {
  const used = new Set(existing.map((o) => o.label));
  for (let i = 0; ; i++) {
    const label = optionLabelFromIndex(i);
    if (!used.has(label)) {
      return label;
    }
  }
}

function optionLabelFromIndex(index: number): string {
  let n = index;
  let label = '';
  do {
    label = String.fromCharCode(65 + (n % 26)) + label;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return label;
}

// --- which type-specific fields a question type exposes ---

export interface QuestionShape {
  priceRange: boolean;
  theme: boolean;
  selectionMode: boolean;
}

const SECRET_TYPES: readonly string[] = [
  QuestionTypes.Secret,
  QuestionTypes.SecretPublicPrice,
  QuestionTypes.SecretNoQuestion,
];

const STAKE_TYPES: readonly string[] = [QuestionTypes.Stake, QuestionTypes.StakeAll];

export function questionShape(typeName: string): QuestionShape {
  const isSecret = SECRET_TYPES.includes(typeName);
  return {
    priceRange: isSecret || STAKE_TYPES.includes(typeName),
    theme: isSecret,
    selectionMode: isSecret,
  };
}

/** The well-known param names used as plain simple/duration fields. */
export const QUESTION_PARAM = {
  body: P.Question,
  answer: P.Answer,
  answerType: P.AnswerType,
  answerDeviation: P.AnswerDeviation,
  announcedTheme: P.Theme,
  price: P.Price,
  selectionMode: P.SelectionMode,
  answerDuration: P.AnswerDuration,
} as const;

export function buildContentParam(items: ContentItem[]): StepParameter {
  return {
    type: StepParameterTypes.Content,
    isRef: false,
    simpleValue: '',
    contentValue: items,
  };
}
