import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { App } from '../src/App.js';
import { clearAutosave } from '../src/siq/autosave.js';

afterEach(async () => {
  await clearAutosave();
});

describe('App', () => {
  it('mounts and shows the start screen when no package is open', async () => {
    render(<App />);
    // toolbar title and the empty-state prompt both render
    expect(screen.getAllByText('SiQuester+').length).toBeGreaterThan(0);
    // findByText throws if the empty-state heading never appears
    expect(await screen.findByText('No package open')).toBeTruthy();
  });
});
