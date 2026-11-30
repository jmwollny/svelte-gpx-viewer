import { writable } from 'svelte/store';
import { DEFAULT_PITCH, DEFAULT_ZOOM } from '../lib/camera.js';
import { browserTimeZone } from '../lib/timezone.js';

/** The state before any file is loaded. */
export const initialRouteState = () => ({
  loadId: 0, // goes up each time a GPX file is loaded; UI state keyed on it resets
  name: null, // route name from the GPX file
  coords: [], // [lon, lat] per GPS point
  timestamps: [], // ms since epoch, one per coordinate (empty if the file has no times)
  elevations: [], // metres (or null), one per coordinate
  speeds: [], // m/s (or null), one per coordinate; see lib/metrics.js
  position: 0, // index into coords
  longLat: null, // coords[position], for display
  paused: true,
  realTime: false,
  zoom: DEFAULT_ZOOM,
  pitch: DEFAULT_PITCH,
  // Video sync points, sorted by videoTime: [{ videoTime (s), rideTime (epoch ms), rate }]
  // See src/lib/sync.js
  syncPoints: [],
  // IANA time zone the ride clock is shown and typed in (saved per ride)
  timeZone: browserTimeZone(),
  // GoPro clips playing beside the map, one after another (see lib/playlist.js):
  // [{ url (object URL), name, syncedBy: 'gps' | 'camera-clock', duration (s),
  //    rideStart (epoch ms), offset (s on the combined timeline) }]
  videos: [],
  activeVideo: 0, // index of the clip in the visible video element
  videoSlot: 0 // which of VideoPanel's two stacked <video> elements is visible
});

export const routeStore = writable(initialRouteState());
