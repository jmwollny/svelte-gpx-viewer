// Saves a ride's sync settings (sync points and ride-clock time zone) in the
// browser, so a reload keeps them. A ride is identified by its first
// timestamp and its number of points.

import { normalizeSyncPoints } from './sync.js';
import { isValidTimeZone } from './timezone.js';

const rideKey = (timestamps) => `${timestamps[0]}:${timestamps.length}`;

const read = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
};

const write = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or disabled: settings last until the page is reloaded
  }
};

/** Saved sync points for this ride, or null if there are none (or they are bad). */
export const loadSyncPoints = (timestamps) =>
  normalizeSyncPoints(read(`gpx-viewer:sync:${rideKey(timestamps)}`));

export const saveSyncPoints = (timestamps, points) =>
  write(`gpx-viewer:sync:${rideKey(timestamps)}`, points);

/** Saved ride-clock time zone for this ride, or null. */
export const loadTimeZone = (timestamps) => {
  const timeZone = read(`gpx-viewer:tz:${rideKey(timestamps)}`);
  return isValidTimeZone(timeZone) ? timeZone : null;
};

export const saveTimeZone = (timestamps, timeZone) =>
  write(`gpx-viewer:tz:${rideKey(timestamps)}`, timeZone);
