import { writable } from 'svelte/store';

// Display preferences, independent of the loaded ride. Saved in the browser
// so they survive a reload.

const STORAGE_KEY = 'gpx-viewer:settings';

// Where the elevation readout comes from:
// - 'terrain': Mapbox's elevation model at the marker. Accurate ground height.
// - 'file': the GPX <ele> values. A barometric altimeter (as on a Karoo)
//   drifts with the weather, often by tens of metres over a ride.
export const ELEVATION_SOURCES = ['terrain', 'file'];

export const initialSettings = () => ({
  showStats: true, // speed and elevation laid over the map
  elevationSource: 'terrain',
  // Real-time playback jumps over stops of 30 s or more (lib/timeline.js STOP_GAP)
  skipStops: false,
});

/** Saved settings checked field by field; anything unusable gets its default. */
export const normalizeSettings = (saved) => {
  const settings = initialSettings();
  if (saved && typeof saved === 'object') {
    if (typeof saved.showStats === 'boolean') settings.showStats = saved.showStats;
    if (typeof saved.skipStops === 'boolean') settings.skipStops = saved.skipStops;
    if (ELEVATION_SOURCES.includes(saved.elevationSource)) {
      settings.elevationSource = saved.elevationSource;
    }
  }
  return settings;
};

const load = () => {
  try {
    return normalizeSettings(JSON.parse(localStorage.getItem(STORAGE_KEY)));
  } catch {
    return initialSettings();
  }
};

export const settingsStore = writable(load());

settingsStore.subscribe((settings) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage full or disabled: settings last until the page is reloaded
  }
});
