import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import { tick } from 'svelte';
import RideStats from '../../src/components/RideStats.svelte';
import { routeStore } from '../../src/stores/routeStore.js';
import { settingsStore } from '../../src/stores/settingsStore.js';
import { setLoadedRide } from '../helpers/ui.js';

const stats = () => screen.queryByTestId('ride-stats');

// A loaded ride whose speed rises 1 m/s and elevation 1 m per point
const loadRide = (overrides = {}) => {
  setLoadedRide({ count: 20 });
  routeStore.update((s) => ({
    ...s,
    speeds: s.coords.map((_, i) => 5 + i),
    elevations: s.coords.map((_, i) => 100 + i),
    ...overrides,
  }));
};

describe('RideStats', () => {
  it('shows nothing before a ride is loaded', () => {
    render(RideStats);
    expect(stats()).toBeNull();
  });

  it('shows the speed and elevation at the current point', () => {
    loadRide({ position: 3 });
    render(RideStats);
    expect(stats().textContent).toMatch(/28\.8\s*km\/h\s*Speed/); // 8 m/s
    expect(stats().textContent).toMatch(/103\s*m\s*Elevation/);
  });

  it('follows playback', async () => {
    loadRide();
    render(RideStats);
    routeStore.update((s) => ({ ...s, position: 10 }));
    await tick();
    expect(stats().textContent).toMatch(/54\.0\s*km\/h/); // 15 m/s
    expect(stats().textContent).toMatch(/110\s*m/);
  });

  it('leaves out whichever value the file does not have', () => {
    loadRide({ elevations: Array(20).fill(null) });
    render(RideStats);
    expect(stats().textContent).toMatch(/Speed/);
    expect(stats().textContent).not.toMatch(/Elevation/);
  });

  it('is hidden when the file has neither', () => {
    loadRide({ speeds: Array(20).fill(null), elevations: Array(20).fill(null) });
    render(RideStats);
    expect(stats()).toBeNull();
  });

  it('can be switched off', async () => {
    loadRide();
    render(RideStats);
    settingsStore.set({ showStats: false });
    await tick();
    expect(stats()).toBeNull();
  });
});
