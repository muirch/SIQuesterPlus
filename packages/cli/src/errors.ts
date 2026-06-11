/**
 * An expected operational failure (bad input file, missing tool, …). The
 * message is already localized at the throw site; runCli prints it to stderr
 * and exits with EXIT_FAILURE. Anything else escaping a command is a bug but
 * is reported the same way rather than as a stack trace.
 */
export class CliError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CliError';
  }
}
