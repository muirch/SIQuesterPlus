import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // web carries its test config in vite.config.ts (jsdom + core source alias)
    projects: ['packages/*/vitest.config.ts', 'apps/web/vite.config.ts'],
  },
});
