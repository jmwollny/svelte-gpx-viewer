import { writable } from 'svelte/store';

export const routeStore = writable({
  position: 0,
  coordinates: [],
  coordinateCount: 0,
  paused: false,
  zoom: 15,
  pitch: 60,
  duration: 600,
  speed: 0.1,
  curve: 0.1,
  longLat: null,
  trackpoints: null,
  trackpointsInProgress: null,
  timestamps: [], // ms since epoch, one per coordinate (empty if the file has no times)
  files: [],
  realTime: false,
  name: null, // route name from the GPX file
  // Video sync points, sorted by videoTime: [{ videoTime (s), rideTime (epoch ms), rate }]
  // See src/lib/sync.js
  syncPoints: []
});