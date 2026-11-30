// Runs in Europe/London: the test ride starts at 11:00:00 BST.
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import { tick } from 'svelte';
import ProgressInfo from '../../src/components/ProgressInfo.svelte';
import { routeStore } from '../../src/stores/routeStore.js';
import { settingsStore } from '../../src/stores/settingsStore.js';
import { terrainStore } from '../../src/stores/terrainStore.js';
import { setLoadedRide } from '../helpers/ui.js';

const value = (label) => screen.getByText(label).nextElementSibling.textContent;

describe('ProgressInfo', () => {
  it('shows dashes before a route is loaded', () => {
    render(ProgressInfo);
    for (const label of ['Point', 'Lat, long', 'Speed', 'Elevation']) expect(value(label)).toBe('–');
    expect(screen.queryByText('Start')).toBeNull();
  });

  it('shows the current point, position, speed and elevation', async () => {
    const ride = setLoadedRide({ count: 60 });
    routeStore.update((s) => ({
      ...s,
      position: 9,
      longLat: ride.coords[9],
      elevations: s.coords.map((_, i) => 100 + i),
      speeds: s.coords.map(() => 5),
    }));
    terrainStore.set({ elevation: 31.6 });
    render(ProgressInfo);
    await tick();
    expect(value('Point')).toBe('10 / 60');
    expect(value('Lat, long')).toBe(`${ride.coords[9][1].toFixed(5)}, ${ride.coords[9][0].toFixed(5)}`);
    expect(value('Speed')).toBe('18.0 km/h');
    expect(value('Elevation')).toBe('32 m'); // map terrain, the default

    settingsStore.update((s) => ({ ...s, elevationSource: 'file' }));
    await tick();
    expect(value('Elevation')).toBe('109 m');
  });

  it('shows the ride’s start, finish and elapsed time', () => {
    setLoadedRide({ count: 3601 });
    render(ProgressInfo);
    expect(value('Start')).toBe('11:00:00');
    expect(value('Finish')).toBe('12:00:00');
    expect(value('Elapsed')).toBe('1 h 00 min');
  });

  it('shows start and finish in the ride’s time zone', () => {
    setLoadedRide({ count: 3601 });
    routeStore.update((s) => ({ ...s, timeZone: 'America/New_York' }));
    render(ProgressInfo);
    expect(value('Start')).toBe('06:00:00');
    expect(value('Finish')).toBe('07:00:00');
  });
});
