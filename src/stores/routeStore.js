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
  syncOffset: 0, // seconds after the first timestamp that video 0:00 shows
  playbackRate: 1 // ride seconds per video second
});