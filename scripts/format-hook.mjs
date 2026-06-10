// PostToolUse hook: prettier-format the file Claude just edited. Never blocks (always exits 0).
import { execFileSync } from 'node:child_process';

let raw = '';
for await (const chunk of process.stdin) raw += chunk;

try {
  const file = JSON.parse(raw)?.tool_input?.file_path ?? '';
  if (!/\.(ts|tsx|js|mjs|cjs|css|json|md|html|yaml|yml)$/.test(file)) process.exit(0);
  if (/\/si\/|\/fixtures\/|\/dist\/|\/coverage\//.test(file)) process.exit(0);
  execFileSync('pnpm', ['exec', 'prettier', '--write', '--log-level', 'silent', file], {
    cwd: process.env.CLAUDE_PROJECT_DIR,
    stdio: 'ignore',
    timeout: 20000,
  });
} catch {
  // Formatting must never block an edit.
}
process.exit(0);
