// Camera moves and view presets.

export const DEFAULT_ZOOM = 15;
export const REALTIME_ZOOM = 17; // closer in, to follow the rider
export const DEFAULT_PITCH = 60;
export const OVERVIEW = { pitch: 0, zoom: 12 };

/**
 * The starting view for a mode. Used when a route loads, by Reset zoom, and
 * when Real-time is switched, so they all agree.
 * @param {boolean} realTime
 */
export const defaultView = (realTime) => ({
  zoom: realTime ? REALTIME_ZOOM : DEFAULT_ZOOM,
  pitch: DEFAULT_PITCH,
});

const EASE_DURATION = 600; // ms, for button presses
export const STEP_DURATION = 200; // ms, for step playback and slider seeks

/**
 * Eases the camera to `center` at a steady speed.
 * @param {import('mapbox-gl').Map | undefined} map
 * @param {[number, number] | null} center
 * @param {{ zoom: number, pitch: number }} view
 */
export const easeCamera = (map, center, { zoom, pitch }, duration = EASE_DURATION) => {
  if (!map || !center) return;
  map.panTo(center, { zoom, pitch, duration, easing: (t) => t });
};

/**
 * Moves the camera to `center` at once. Real-time playback calls this every
 * frame; easing would restart each frame and judder.
 * @param {import('mapbox-gl').Map | undefined} map
 * @param {[number, number] | null} center
 * @param {{ zoom: number, pitch: number }} view
 */
export const followCamera = (map, center, { zoom, pitch }) => {
  if (!map || !center) return;
  map.jumpTo({ center, zoom, pitch });
};

/**
 * Moves the camera to `center` at once and clears any rotation, for a newly
 * loaded route.
 * @param {import('mapbox-gl').Map | undefined} map
 * @param {[number, number] | null} center
 * @param {{ zoom: number, pitch: number }} view
 */
export const resetCamera = (map, center, { zoom, pitch }) => {
  if (!map || !center) return;
  map.jumpTo({ center, zoom, pitch, bearing: 0 });
};
