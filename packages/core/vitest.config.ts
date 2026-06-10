import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'core',
    environment: 'node',
    include: ['test/**/*.test.ts'],
    // fixture round-trips move megabytes of media; coverage instrumentation
    // makes them exceed the 5 s default
    testTimeout: 60_000,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      reporter: ['text', 'html'],
      // M1 acceptance gate: ≥ 90 % on the format-critical xml/ and zip/ layers
      thresholds: {
        'src/xml/**': { statements: 90, branches: 90, functions: 90, lines: 90 },
        'src/zip/**': { statements: 90, branches: 90, functions: 90, lines: 90 },
      },
    },
  },
});
