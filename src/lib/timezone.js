// Time zone helpers built on Intl, so clock times can be shown and read in
// the time zone a ride was filmed in rather than the browser's. Pure apart
// from reading the browser's default time zone.

/** The browser's time zone, e.g. "Europe/London". */
export const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** True if `timeZone` is an IANA time zone name the browser knows. */
export const isValidTimeZone = (timeZone) => {
  if (typeof timeZone !== 'string' || timeZone === '') return false;
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone });
    return true;
  } catch {
    return false;
  }
};

/** Every time zone to offer, sorted, always including UTC and the browser's own. */
export const listTimeZones = () => {
  const zones = new Set(
    typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : []
  );
  zones.add('UTC');
  zones.add(browserTimeZone());
  return [...zones].sort();
};

// Creating formatters is slow, and the clock is formatted every frame
const formatters = new Map();
const formatter = (timeZone, options) => {
  const key = `${timeZone}|${JSON.stringify(options)}`;
  if (!formatters.has(key)) {
    formatters.set(key, new Intl.DateTimeFormat('en-GB', { timeZone, ...options }));
  }
  return formatters.get(key);
};

const WALL_CLOCK = {
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
};

/**
 * The date and wall-clock time at `ms` (epoch) in `timeZone`.
 * @returns {{ year: number, month: number, day: number, hour: number, minute: number, second: number }}
 */
export const zonedParts = (ms, timeZone) => {
  const parts = {};
  for (const { type, value } of formatter(timeZone, WALL_CLOCK).formatToParts(ms)) {
    if (type !== 'literal') parts[type] = Number(value);
  }
  return parts;
};

// How far ahead of UTC `timeZone` is at `ms`, in ms (e.g. 3600000 for BST)
const offsetAt = (ms, timeZone) => {
  const p = zonedParts(ms, timeZone);
  const wall = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return wall - Math.floor(ms / 1000) * 1000;
};

/**
 * The epoch ms when the clock in `timeZone` shows the given date and time.
 * Day overflow is allowed (day 32 is the 1st of next month). A time skipped
 * by a clock change resolves to just after the change.
 * @param {{ year: number, month: number, day: number, hour: number, minute: number }} wall
 * @param {number} secondsMs seconds past the minute, in ms
 * @param {string} timeZone
 */
export const zonedTimeToEpoch = ({ year, month, day, hour, minute }, secondsMs, timeZone) => {
  const wall = Date.UTC(year, month - 1, day, hour, minute, 0) + secondsMs;
  // The offset depends on the answer, so guess once and correct
  const guess = wall - offsetAt(wall, timeZone);
  return wall - offsetAt(guess, timeZone);
};

/**
 * Short name for `timeZone` at `ms`, e.g. "BST", "GMT", "CEST" or "GMT-4".
 * @param {number} ms
 * @param {string} timeZone
 */
export const timeZoneLabel = (ms, timeZone) =>
  formatter(timeZone, { timeZoneName: 'short' })
    .formatToParts(ms)
    .find((part) => part.type === 'timeZoneName')?.value ?? timeZone;
