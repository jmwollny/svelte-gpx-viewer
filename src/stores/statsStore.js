import { derived } from 'svelte/store';
import { routeStore } from './routeStore.js';
import { settingsStore } from './settingsStore.js';
import { terrainStore } from './terrainStore.js';

// The speed (m/s) and elevation (m) to show for where the marker is now, with
// elevation taken from the chosen source. Null where there is no value.
export const statsStore = derived(
  [routeStore, terrainStore, settingsStore],
  ([$route, $terrain, $settings]) => ({
    speed: $route.speeds[$route.position] ?? null,
    elevation:
      $settings.elevationSource === 'terrain'
        ? $terrain.elevation
        : $route.elevations[$route.position] ?? null,
  })
);
