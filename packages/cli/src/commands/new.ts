/**
 * `siq new` — create a package from a template.
 *
 * `classic` (default): N standard rounds of themes × questions with classic
 * price progression (price = 100 × question № × round №) plus a final round
 * with one theme; question skeletons mirror what the original SIQuester
 * creates (empty text content + one empty right answer). `empty`: metadata only.
 */

import {
  createContentItem,
  createDocument,
  createQuestion,
  createRound,
  createTheme,
  QuestionParameterNames,
  RoundTypes,
  StepParameterTypes,
  type Question,
  type SiqPackage,
} from '@siquesterplus/core';
import { InvalidArgumentError, Option, type Command } from 'commander';

import { CliError } from '../errors.js';
import { outLine } from '../io.js';
import { pathExists, saveDocumentToFile } from '../lib/files.js';
import type { CliContext } from '../main.js';

interface NewOptions {
  name: string;
  author: string;
  rounds: number;
  themes: number;
  questions: number;
  template: 'classic' | 'empty';
  force?: boolean;
}

export function registerNewCommand(program: Command, ctx: CliContext): void {
  const { t } = ctx;

  const parseCount = (value: string): number => {
    const count = Number(value);

    if (!Number.isInteger(count) || count <= 0) {
      throw new InvalidArgumentError(t('new.invalidCount', { value }));
    }

    return count;
  };

  program
    .command('new')
    .description(t('new.description'))
    .argument('<file>', t('new.fileArg'))
    .requiredOption('--name <name>', t('new.nameOption'))
    .requiredOption('--author <author>', t('new.authorOption'))
    .option('--rounds <n>', t('new.roundsOption'), parseCount, 3)
    .option('--themes <n>', t('new.themesOption'), parseCount, 6)
    .option('--questions <n>', t('new.questionsOption'), parseCount, 5)
    .addOption(
      new Option('--template <template>', t('new.templateOption'))
        .choices(['classic', 'empty'])
        .default('classic'),
    )
    .option('--force', t('common.forceOption'))
    .option('--lang <code>', t('cli.langOption'))
    .action(async (file: string, options: NewOptions) => {
      if (options.force !== true && (await pathExists(file))) {
        throw new CliError(t('common.fileExists', { path: file }));
      }

      const doc = createDocument(options.name, options.author);
      doc.package.language = ctx.lang === 'ru' ? 'ru-RU' : 'en-US';

      if (options.template === 'classic') {
        buildClassicRounds(doc.package, options, ctx);
      }

      await saveDocumentToFile(doc, file);

      const themeCount = doc.package.rounds.reduce((sum, round) => sum + round.themes.length, 0);
      const questionCount = doc.package.rounds.reduce(
        (sum, round) => sum + round.themes.reduce((s, theme) => s + theme.questions.length, 0),
        0,
      );

      outLine(
        ctx.io,
        t('new.created', {
          path: file,
          rounds: t('common.rounds', { count: doc.package.rounds.length }),
          themes: t('common.themes', { count: themeCount }),
          questions: t('common.questions', { count: questionCount }),
        }),
      );
    });
}

function buildClassicRounds(pkg: SiqPackage, options: NewOptions, ctx: CliContext): void {
  const { t } = ctx;

  for (let r = 1; r <= options.rounds; r += 1) {
    const round = createRound(t('new.roundName', { number: r }));

    for (let th = 1; th <= options.themes; th += 1) {
      const theme = createTheme(t('new.themeName', { number: th }));

      for (let q = 1; q <= options.questions; q += 1) {
        theme.questions.push(skeletonQuestion(100 * q * r));
      }

      round.themes.push(theme);
    }

    pkg.rounds.push(round);
  }

  const finalRound = createRound(t('new.finalRoundName'), RoundTypes.Final);
  const finalTheme = createTheme(t('new.themeName', { number: 1 }));
  finalTheme.questions.push(skeletonQuestion(0));
  finalRound.themes.push(finalTheme);
  pkg.rounds.push(finalRound);
}

/** An empty question shell: blank text content and one blank right answer. */
function skeletonQuestion(price: number): Question {
  const question = createQuestion(price);

  question.parameters.set(QuestionParameterNames.Question, {
    type: StepParameterTypes.Content,
    isRef: false,
    simpleValue: '',
    contentValue: [createContentItem()],
  });

  return question;
}
