import { describe, expect, it } from 'vitest';

import { run } from './helpers.js';

describe('siq program', () => {
  it('prints help with exit 0', async () => {
    const result = await run(['--help']);
    expect(result.code).toBe(0);
    expect(result.stdout).toContain('siq');
  });

  it('prints localized help in russian', async () => {
    const result = await run(['--help', '--lang', 'ru']);
    expect(result.code).toBe(0);
    expect(result.stdout).toContain('пакетов SIGame');
  });

  it('exits 2 on an unknown command', async () => {
    const result = await run(['frobnicate']);
    expect(result.code).toBe(2);
  });

  it('exits 2 on an unknown option', async () => {
    const result = await run(['--frobnicate']);
    expect(result.code).toBe(2);
  });

  it('prints the version', async () => {
    const result = await run(['--version']);
    expect(result.code).toBe(0);
    expect(result.stdout.trim()).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
