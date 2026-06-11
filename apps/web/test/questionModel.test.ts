import { createContentItem, createQuestion, QuestionTypes } from '@siquesterplus/core';
import { describe, expect, it } from 'vitest';

import {
  getAnswerOptions,
  getContentItems,
  getNumberSetParam,
  getSimpleParam,
  nextOptionLabel,
  questionShape,
  QUESTION_PARAM,
  setAnswerOptions,
  setContentItems,
  setNumberSetParam,
  setSimpleParam,
} from '../src/siq/questionModel.js';

describe('questionModel', () => {
  it('round-trips content items in a content param', () => {
    const q = createQuestion(100);
    const items = [createContentItem('text', 'Hello'), createContentItem('image', 'pic.png')];
    items[1]!.isRef = true;
    setContentItems(q, QUESTION_PARAM.body, items);
    expect(getContentItems(q, QUESTION_PARAM.body)).toEqual(items);
    expect(q.parameters.get(QUESTION_PARAM.body)?.type).toBe('content');
  });

  it('deletes simple params when set to empty', () => {
    const q = createQuestion(100);
    setSimpleParam(q, QUESTION_PARAM.answerType, 'number');
    expect(getSimpleParam(q, QUESTION_PARAM.answerType)).toBe('number');
    setSimpleParam(q, QUESTION_PARAM.answerType, '');
    expect(q.parameters.has(QUESTION_PARAM.answerType)).toBe(false);
  });

  it('stores a numberSet price range', () => {
    const q = createQuestion(100);
    setNumberSetParam(q, QUESTION_PARAM.price, { minimum: 100, maximum: 500, step: 100 });
    expect(getNumberSetParam(q, QUESTION_PARAM.price)).toEqual({
      minimum: 100,
      maximum: 500,
      step: 100,
    });
  });

  it('round-trips labelled answer options as a group param', () => {
    const q = createQuestion(100);
    setAnswerOptions(q, [
      { label: 'A', items: [createContentItem('text', 'First')] },
      { label: 'B', items: [createContentItem('text', 'Second')] },
    ]);
    const options = getAnswerOptions(q);
    expect(options.map((o) => o.label)).toEqual(['A', 'B']);
    expect(options[0]!.items[0]!.value).toBe('First');
    expect(q.parameters.get('answerOptions')?.type).toBe('group');
  });

  it('generates sequential option labels', () => {
    expect(nextOptionLabel([])).toBe('A');
    expect(nextOptionLabel([{ label: 'A', items: [] }])).toBe('B');
    expect(nextOptionLabel([{ label: 'B', items: [] }])).toBe('A');
  });

  it('exposes type-specific fields per question type', () => {
    expect(questionShape(QuestionTypes.Secret)).toEqual({
      priceRange: true,
      theme: true,
      selectionMode: true,
    });
    expect(questionShape(QuestionTypes.Stake)).toEqual({
      priceRange: true,
      theme: false,
      selectionMode: false,
    });
    expect(questionShape(QuestionTypes.Default)).toEqual({
      priceRange: false,
      theme: false,
      selectionMode: false,
    });
  });
});
