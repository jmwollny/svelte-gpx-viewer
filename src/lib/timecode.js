// Formatting and parsing for video timecodes and clock times. Pure functions:
// no DOM or Mapbox access.

import { browserTimeZone, zonedParts, zonedTimeToEpoch } from './timezone.js';

const pad = (n) => String(n).padStart(2, '0');

/**
 * Seconds as a video timecode, to a tenth of a second.
 * 83.45 -> "0:01:23.4", -5 -> "-0:00:05.0"
 * @param {number | null} seconds
 */
export const formatTimecode = (seconds) => {
  if (seconds === null || !Number.isFinite(seconds)) return '-:--:--.-';
  const tenths = Math.floor(Math.abs(seconds) * 10 + 1e-6);
  const sign = seconds < 0 && tenths > 0 ? '-' : '';
  const h = Math.floor(tenths / 36000);
  const m = Math.floor(tenths / 600) % 60;
  const s = Math.floor(tenths / 10) % 60;
  return `${sign}${h}:${pad(m)}:${pad(s)}.${tenths % 10}`;
};

/**
 * Parses a video timecode: "1:23:45.5", "23:45", "45" or "-0:30".
 * Returns seconds, or null if the text is not a timecode.
 * @param {string} text
 */
export const parseTimecode = (text) => {
  const trimmed = String(text).trim();
  const negative = trimmed.startsWith('-');
  const parts = (negative ? trimmed.slice(1) : trimmed).split(':');
  if (parts.length > 3) return null;
  const last = parts.length - 1;
  for (let i = 0; i <= last; i++) {
    const pattern = i === last ? /^\d+(\.\d+)?$/ : /^\d+$/;
    if (!pattern.test(parts[i])) return null;
  }
  const nums = parts.map(Number);
  if (nums.slice(1).some((n) => n >= 60)) return null;
  const seconds = nums.reduce((total, n) => total * 60 + n, 0);
  return negative ? -seconds : seconds;
};

/**
 * Epoch ms as a 24-hour clock time in `timeZone` (default: the browser's),
 * e.g. "10:41:05". With `tenths`, adds tenths of a second when they are not
 * zero ("10:41:05.3").
 * @param {number | null} ms
 * @param {{ tenths?: boolean, timeZone?: string }} [options]
 */
export const formatClock = (ms, { tenths = false, timeZone = browserTimeZone() } = {}) => {
  if (ms === null || !Number.isFinite(ms)) return '--:--:--';
  const p = zonedParts(ms, timeZone);
  const base = `${pad(p.hour)}:${pad(p.minute)}:${pad(p.second)}`;
  const t = Math.floor((((ms % 1000) + 1000) % 1000) / 100);
  return tenths && t > 0 ? `${base}.${t}` : base;
};

/**
 * Turns a clock time in `timeZone` ("10:41" or "10:41:05") into epoch ms,
 * picking the day that puts it closest to the ride, so rides that cross
 * midnight work. Returns null if the text is not a clock time.
 * @param {string} text
 * @param {number} rideStart epoch ms
 * @param {number} rideEnd epoch ms
 * @param {string} [timeZone] default: the browser's
 */
export const clockTimeNearRide = (text, rideStart, rideEnd, timeZone = browserTimeZone()) => {
  const match = String(text).trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}(?:\.\d+)?))?$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3] ?? 0);
  if (hours > 23 || minutes > 59 || seconds >= 60) return null;

  const rideDay = zonedParts(rideStart, timeZone);
  let best = null;
  let bestDistance = Infinity;
  for (const dayOffset of [-1, 0, 1]) {
    const t = zonedTimeToEpoch(
      { ...rideDay, day: rideDay.day + dayOffset, hour: hours, minute: minutes },
      Math.round(seconds * 1000),
      timeZone
    );
    const distance = t < rideStart ? rideStart - t : t > rideEnd ? t - rideEnd : 0;
    if (distance < bestDistance) {
      best = t;
      bestDistance = distance;
    }
  }
  return best;
};
