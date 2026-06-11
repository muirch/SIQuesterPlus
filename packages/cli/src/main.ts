/**
 * Program assembly and the in-process entry point. bin/siq.js is a thin shim
 * around runCli(); integration tests call runCli() directly with collecting
 * io sinks — the same code path end to end, no subprocess needed.
 */

import { Command, CommanderError } from 'commander';

import { CliError } from './errors.js';
import { registerExportCommand } from './commands/export.js';
import { registerImportCommand } from './commands/importTxt.js';
import { registerMediaCommand } from './commands/mediaOptimize.js';
import { registerNewCommand } from './commands/new.js';
import { registerPackCommand } from './commands/pack.js';
import { registerStatsCommand } from './commands/stats.js';
import { registerUnpackCommand } from './commands/unpack.js';
import { registerValidateCommand } from './commands/validate.js';
import { createTranslator, detectLanguage, type Language, type Translator } from './i18n.js';
import { errLine, EXIT_FAILURE, EXIT_OK, EXIT_USAGE, processIo, type CliIo } from './io.js';

export interface CliContext {
  t: Translator;
  lang: Language;
  io: CliIo;
  env: Readonly<Record<string, string | undefined>>;
  /** Set by commands that finish without throwing but must exit non-zero. */
  exitCode: number;
}

const CLI_VERSION = '0.1.0';

export function buildProgram(ctx: CliContext): Command {
  const { t } = ctx;

  const program = new Command('siq');

  program
    .description(t('cli.description'))
    .version(CLI_VERSION)
    .option('--lang <code>', t('cli.langOption'))
    .exitOverride()
    .configureOutput({
      writeOut: (text) => {
        ctx.io.out(text);
      },
      writeErr: (text) => {
        ctx.io.err(text);
      },
    });

  registerNewCommand(program, ctx);
  registerValidateCommand(program, ctx);
  registerStatsCommand(program, ctx);
  registerUnpackCommand(program, ctx);
  registerPackCommand(program, ctx);
  registerExportCommand(program, ctx);
  registerImportCommand(program, ctx);
  registerMediaCommand(program, ctx);

  return program;
}

export async function runCli(
  argv: readonly string[],
  io: CliIo = processIo(),
  env: Readonly<Record<string, string | undefined>> = process.env,
): Promise<number> {
  const lang = detectLanguage(argv, env);
  const t = await createTranslator(lang);
  const ctx: CliContext = { t, lang, io, env, exitCode: EXIT_OK };
  const program = buildProgram(ctx);

  try {
    await program.parseAsync([...argv], { from: 'user' });
  } catch (error) {
    if (error instanceof CommanderError) {
      // help/version exit "errors" carry code 0; real usage errors exit 2
      return error.exitCode === 0 ? EXIT_OK : EXIT_USAGE;
    }

    const message =
      error instanceof CliError || error instanceof Error ? error.message : String(error);
    errLine(io, t('common.error', { message }));
    return EXIT_FAILURE;
  }

  return ctx.exitCode;
}
