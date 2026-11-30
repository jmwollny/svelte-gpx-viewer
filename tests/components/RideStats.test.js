import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import { tick } from 'svelte';
import RideStats from '../../src/components/RideStats.svelte';
import { routeStore } from '../../src/stores/routeStore.js';
import { settingsStore } from '../../src/stores/settingsStore.js';
import { terrainStore } from '../../src/stores/terrainStore.js';
import { setLoadedRide } from '../helpers/ui.js';

const stats = () => screen.queryByTestId('ride-stats');
const useFileElevation = () => settingsStore.update((s) => ({ ...s, elevationSource: 'file' }));

// A loaded ride whose speed rises 1 m/s and file elevation 1 m per point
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

  it('shows the speed at the current point and the terrain height under the marker', () => {
    loadRide({ position: 3 });
    terrainStore.set({ elevation: 31.6 });
    render(RideStats);
    expect(stats().textContent).toMatch(/28\.8\s*km\/h\s*Speed/); // 8 m/s
    expect(stats().textContent).toMatch(/32\s*m\s*Elevation/);
  });

  it('leaves elevation out until the terrain has loaded', () => {
    loadRide();
    render(RideStats);
    expect(stats().textContent).toMatch(/Speed/);
    expect(stats().textContent).not.toMatch(/Elevation/);
  });

  it('can show the elevation recorded in the file instead', () => {
    loadRide({ position: 3 });
    terrainStore.set({ elevation: 31.6 });
    useFileElevation();
    render(RideStats);
    expect(stats().textContent).toMatch(/103\s*m\s*Elevation/);
  });

  it('follows playback', async () => {
    loadRide();
    useFileElevation();
    render(RideStats);
    routeStore.update((s) => ({ ...s, position: 10 }));
    await tick();
    expect(stats().textContent).toMatch(/54\.0\s*km\/h/); // 15 m/s
    expect(stats().textContent).toMatch(/110\s*m/);
  });

  it('is hidden when there is neither speed nor elevation', () => {
    loadRide({ speeds: Array(20).fill(null), elevations: Array(20).fill(null) });
    useFileElevation();
    render(RideStats);
    expect(stats()).toBeNull();
  });

  it('can be switched off', async () => {
    loadRide();
    render(RideStats);
    settingsStore.update((s) => ({ ...s, showStats: false }));
    await tick();
    expect(stats()).toBeNull();
  });
});
