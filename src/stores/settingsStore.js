import { writable } from 'svelte/store';

// Display preferences, independent of the loaded ride. Saved in the browser
// so they survive a reload.

const STORAGE_KEY = 'gpx-viewer:settings';

// Where the elevation readout comes from:
// - 'terrain': Mapbox's elevation model at the marker. Accurate ground height.
// - 'file': the GPX <ele> values. A barometric altimeter (as on a Karoo)
//   drifts with the weather, often by tens of metres over a ride.
export const ELEVATION_SOURCES = ['terrain', 'file'];

// The GoPro video in overlay mode:
// - 'off': hidden; the map fills the window (the video still drives it)
// - 'inset': the map fills the window, the video sits in a corner
// - 'main': the video fills the window, the map sits in a corner
export const OVERLAY_VIDEO_LAYOUTS = ['off', 'inset', 'main'];
export const OVERLAY_CORNERS = ['top-right', 'top-left', 'bottom-right', 'bottom-left'];
// The corner box's width, as a share of the window's
export const OVERLAY_SIZES = { small: 0.25, medium: 0.33, large: 0.5 };

export const initialSettings = () => ({
  showStats: true, // speed and elevation laid over the map
  elevationSource: 'terrain',
  // Real-time playback jumps over stops of 30 s or more (lib/timeline.js STOP_GAP)
  skipStops: false,
  overlayVideo: 'off',
  overlayCorner: 'top-right', // clear of the speed and elevation box, bottom left
  overlayVideoSize: 'medium',
  muteVideo: false,
});

/** The next video layout in overlay mode: off, inset, main, off… */
export const nextOverlayVideo = (layout) =>
  OVERLAY_VIDEO_LAYOUTS[(OVERLAY_VIDEO_LAYOUTS.indexOf(layout) + 1) % OVERLAY_VIDEO_LAYOUTS.length];

/** Saved settings checked field by field; anything unusable gets its default. */
export const normalizeSettings = (saved) => {
  const settings = initialSettings();
  if (saved && typeof saved === 'object') {
    if (typeof saved.showStats === 'boolean') settings.showStats = saved.showStats;
    if (typeof saved.skipStops === 'boolean') settings.skipStops = saved.skipStops;
    if (typeof saved.muteVideo === 'boolean') settings.muteVideo = saved.muteVideo;
    if (OVERLAY_VIDEO_LAYOUTS.includes(saved.overlayVideo)) settings.overlayVideo = saved.overlayVideo;
    if (OVERLAY_CORNERS.includes(saved.overlayCorner)) settings.overlayCorner = saved.overlayCorner;
    if (Object.hasOwn(OVERLAY_SIZES, saved.overlayVideoSize)) {
      settings.overlayVideoSize = saved.overlayVideoSize;
    }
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
