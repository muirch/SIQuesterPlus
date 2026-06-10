import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      // run against core sources so tests need no prior `pnpm build`
      '@siquesterplus/core': fileURLToPath(new URL('../core/src/index.ts', import.meta.url)),
    },
  },
  test: {
    name: 'cli',
    environment: 'node',
    include: ['test/**/*.test.ts'],
    // integration tests round-trip real fixture packages and shell out to ffmpeg
    testTimeout: 120_000,
  },
});
