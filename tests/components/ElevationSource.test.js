import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/svelte';
import { get } from 'svelte/store';
import ElevationSource from '../../src/components/ElevationSource.svelte';
import { settingsStore } from '../../src/stores/settingsStore.js';

describe('ElevationSource', () => {
  it('defaults to map terrain and explains it', () => {
    render(ElevationSource);
    expect(screen.getByLabelText('Map terrain').checked).toBe(true);
    expect(screen.getByText(/doesn't drift/)).toBeTruthy();
  });

  it('switches to the heights in the GPS file, warning about drift', async () => {
    render(ElevationSource);
    await fireEvent.click(screen.getByLabelText('GPS file'));
    expect(get(settingsStore).elevationSource).toBe('file');
    expect(screen.getByText(/barometric altimeter can drift/)).toBeTruthy();
  });
});
