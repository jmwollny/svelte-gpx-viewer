// Parses GPX 1.0 / 1.1 text into a flat list of track points.
//
// Reads every <trkpt> in document order, across all <trk> and <trkseg>
// elements, and falls back to <rtept> for route-only files. It looks elements
// up by name, so it does not depend on child order or on which optional
// elements (<metadata>, <name>, ...) are present.

const elementChildren = (el) =>
  Array.from(el.childNodes).filter((node) => node.nodeType === 1);

const childText = (el, name) => {
  const child = elementChildren(el).find((c) => c.localName === name);
  return child ? child.textContent.trim() : null;
};

const toNumber = (text) => {
  if (text === null || text === '') return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
};

const toTime = (text) => {
  if (!text) return null;
  const ms = Date.parse(text);
  return Number.isFinite(ms) ? ms : null;
};

const routeName = (doc) => {
  for (const tag of ['trk', 'rte', 'metadata']) {
    const el = doc.getElementsByTagNameNS('*', tag)[0];
    const name = el && childText(el, 'name');
    if (name) return name;
  }
  return null;
};

/**
 * @param {string} text GPX file contents
 * @returns {{
 *   name: string | null,
 *   points: { lon: number, lat: number, ele: number | null, time: number | null, speed: number | null }[],
 *   hasTimes: boolean,
 *   droppedPoints: number,
 * }}
 * `time` is milliseconds since the epoch (UTC). When `hasTimes` is true,
 * every point has a time and the times never decrease.
 */
export const parseGpx = (text) => {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new Error('the file is not valid XML');
  }

  let elements = doc.getElementsByTagNameNS('*', 'trkpt');
  if (elements.length === 0) {
    elements = doc.getElementsByTagNameNS('*', 'rtept');
  }

  const all = [];
  for (const el of Array.from(elements)) {
    const lat = toNumber(el.getAttribute('lat'));
    const lon = toNumber(el.getAttribute('lon'));
    if (lat === null || lon === null) continue;
    all.push({
      lon,
      lat,
      ele: toNumber(childText(el, 'ele')),
      time: toTime(childText(el, 'time')),
      speed: toNumber(childText(el, 'speed')),
    });
  }

  // Real-time playback needs one timestamp per point, in order. Drop points
  // with no time, and points whose time goes backwards (GPS glitches), so the
  // timestamps and coordinates stay aligned.
  const timed = [];
  let lastTime = -Infinity;
  for (const p of all) {
    if (p.time !== null && p.time >= lastTime) {
      timed.push(p);
      lastTime = p.time;
    }
  }

  // Only trust the timestamps if most points have one. Otherwise keep the
  // whole route and play it without timing.
  const hasTimes =
    timed.length >= 2 &&
    timed.length >= all.length / 2 &&
    timed[timed.length - 1].time > timed[0].time;

  return {
    name: routeName(doc),
    points: hasTimes ? timed : all,
    hasTimes,
    droppedPoints: hasTimes ? all.length - timed.length : 0,
  };
};
