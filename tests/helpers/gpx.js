// Synthetic GPX rides for tests (no real ride data in the repo).

export const RIDE_START = Date.parse('2024-07-20T10:00:00Z'); // 11:00:00 BST

/**
 * A ride sampled once a second, heading north-east, with optional stops
 * where the recorder auto-paused (a gap in the timestamps).
 * @param {{ count?: number, start?: number, stops?: { after: number, seconds: number }[], name?: string | null }} [options]
 *   `stops[].after` is the point index after which the gap happens.
 * @returns {{ text: string, times: number[], coords: [number, number][] }}
 */
export const makeRide = ({ count = 120, start = RIDE_START, stops = [], name = 'Test ride' } = {}) => {
  const times = [];
  const coords = [];
  let t = start;
  for (let i = 0; i < count; i++) {
    times.push(t);
    coords.push([-3 + i * 0.0001, 54.5 + i * 0.0001]);
    const stop = stops.find((s) => s.after === i);
    t += 1000 + (stop ? stop.seconds * 1000 : 0);
  }
  const points = coords
    .map(
      ([lon, lat], i) =>
        `<trkpt lat="${lat}" lon="${lon}"><ele>${100 + i}</ele>` +
        `<time>${new Date(times[i]).toISOString()}</time><speed>5.0</speed></trkpt>`
    )
    .join('\n');
  const text =
    `<?xml version="1.0" encoding="utf-8"?>\n` +
    `<gpx version="1.0" xmlns="http://www.topografix.com/GPX/1/0"><trk>` +
    (name ? `<name>${name}</name>` : '') +
    `<trkseg>\n${points}\n</trkseg></trk></gpx>`;
  return { text, times, coords };
};

/** A GPX file with no timestamps. */
export const makeUntimedRide = (count = 4) =>
  '<gpx><trk><trkseg>' +
  Array.from({ length: count }, (_, i) => `<trkpt lat="51.${i}" lon="0.${i}"/>`).join('') +
  '</trkseg></trk></gpx>';

/** Something with the File interface the app uses. */
export const gpxFile = (name, text) => ({ name, text: async () => text });
