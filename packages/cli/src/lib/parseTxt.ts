/**
 * Happy-path text import (`siq import txt`). A deliberately small line-based
 * format — the original SIQuester's Spard template engine is out of scope
 * (see docs/roadmap.md):
 *
 *   Round: <name>     (Раунд: …)   optional; a default round is created
 *   Theme: <name>     (Тема: …)
 *   <price>. <question text>
 *   Answer: <text>    (Ответ: …)   repeatable; extra lines append
 *
 * Blank lines are ignored, `#` starts a comment. Keywords are
 * case-insensitive in English and Russian.
 */

import {
  createContentItem,
  createQuestion,
  createRound,
  createTheme,
  QuestionParameterNames,
  StepParameterTypes,
  type Question,
  type Round,
} from '@siquesterplus/core';

const ROUND_RE = /^(?:round|раунд)\s*:\s*(.*)$/i;
const THEME_RE = /^(?:theme|тема)\s*:\s*(.*)$/i;
const ANSWER_RE = /^(?:answer|ответ)\s*:\s*(.*)$/i;
const QUESTION_RE = /^(\d+)\s*\.\s*(.*)$/;

export class TxtParseError extends Error {
  constructor(
    readonly line: number,
    /** Locale key under `import.txt.` naming the problem. */
    readonly messageKey: string,
  ) {
    super(`${String(line)}: ${messageKey}`);
    this.name = 'TxtParseError';
  }
}

export interface ParsedTxt {
  rounds: Round[];
  themeCount: number;
  questionCount: number;
}

/** `defaultRoundName` is used when themes appear before any `Round:` line. */
export function parseTxt(text: string, defaultRoundName: string): ParsedTxt {
  const rounds: Round[] = [];
  let themeCount = 0;
  let questionCount = 0;

  let round: Round | undefined;
  let theme: ReturnType<typeof createTheme> | undefined;
  let question: Question | undefined;
  /** Where continuation lines go: the question text or the last answer. */
  let appendTarget: 'question' | 'answer' | undefined;

  const appendText = (question_: Question, extra: string): void => {
    const param = question_.parameters.get(QuestionParameterNames.Question);
    const item = param?.contentValue?.[0];

    if (item !== undefined) {
      item.value = item.value === '' ? extra : `${item.value}\n${extra}`;
    }
  };

  for (const [index, rawLine] of text.split(/\r\n|\r|\n/).entries()) {
    const lineNo = index + 1;
    const line = rawLine.trim();

    if (line === '' || line.startsWith('#')) {
      continue;
    }

    const roundMatch = ROUND_RE.exec(line);

    if (roundMatch !== null) {
      round = createRound(roundMatch[1] ?? '');
      rounds.push(round);
      theme = undefined;
      question = undefined;
      appendTarget = undefined;
      continue;
    }

    const themeMatch = THEME_RE.exec(line);

    if (themeMatch !== null) {
      if (round === undefined) {
        round = createRound(defaultRoundName);
        rounds.push(round);
      }

      theme = createTheme(themeMatch[1] ?? '');
      round.themes.push(theme);
      themeCount += 1;
      question = undefined;
      appendTarget = undefined;
      continue;
    }

    const answerMatch = ANSWER_RE.exec(line);

    if (answerMatch !== null) {
      if (question === undefined) {
        throw new TxtParseError(lineNo, 'answerOutsideQuestion');
      }

      const answer = answerMatch[1] ?? '';

      if (question.right.length === 1 && question.right[0] === '') {
        question.right = [answer];
      } else {
        question.right.push(answer);
      }

      appendTarget = 'answer';
      continue;
    }

    const questionMatch = QUESTION_RE.exec(line);

    if (questionMatch !== null) {
      if (theme === undefined) {
        throw new TxtParseError(lineNo, 'questionOutsideTheme');
      }

      question = createQuestion(Number(questionMatch[1]));
      question.parameters.set(QuestionParameterNames.Question, {
        type: StepParameterTypes.Content,
        isRef: false,
        simpleValue: '',
        contentValue: [createContentItem('text', questionMatch[2] ?? '')],
      });
      theme.questions.push(question);
      questionCount += 1;
      appendTarget = 'question';
      continue;
    }

    // continuation line
    if (question === undefined || appendTarget === undefined) {
      throw new TxtParseError(lineNo, 'textOutsideQuestion');
    }

    if (appendTarget === 'question') {
      appendText(question, line);
    } else {
      const last = question.right.length - 1;
      question.right[last] = `${question.right[last] ?? ''}\n${line}`;
    }
  }

  return { rounds, themeCount, questionCount };
}
