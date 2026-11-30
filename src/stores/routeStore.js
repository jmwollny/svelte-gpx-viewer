import { writable } from 'svelte/store';

export const routeStore = writable({
  name: null, // route name from the GPX file
  coords: [], // [lon, lat] per GPS point
  timestamps: [], // ms since epoch, one per coordinate (empty if the file has no times)
  position: 0, // index into coords
  longLat: null, // coords[position], for display
  paused: false,
  realTime: false,
  zoom: 15,
  pitch: 60,
  // Video sync points, sorted by videoTime: [{ videoTime (s), rideTime (epoch ms), rate }]
  // See src/lib/sync.js
  syncPoints: []
});
