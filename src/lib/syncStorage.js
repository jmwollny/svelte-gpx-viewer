// Saves sync points in the browser per ride, so a reload keeps them. A ride
// is identified by its first timestamp and its number of points.

import { normalizeSyncPoints } from './sync.js';

const storageKey = (timestamps) => `gpx-viewer:sync:${timestamps[0]}:${timestamps.length}`;

/** Saved sync points for this ride, or null if there are none (or they are bad). */
export const loadSyncPoints = (timestamps) => {
  try {
    return normalizeSyncPoints(JSON.parse(localStorage.getItem(storageKey(timestamps))));
  } catch {
    return null;
  }
};

export const saveSyncPoints = (timestamps, points) => {
  try {
    localStorage.setItem(storageKey(timestamps), JSON.stringify(points));
  } catch {
    // Storage full or disabled: sync points last until the page is reloaded
  }
};
