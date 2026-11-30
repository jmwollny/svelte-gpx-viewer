// Ride metrics worked out from the GPS points. Pure functions.

const EARTH_RADIUS = 6371008.8; // metres
const toRadians = (degrees) => (degrees * Math.PI) / 180;

/**
 * Great-circle distance in metres between two [lon, lat] points.
 * @param {[number, number]} a
 * @param {[number, number]} b
 */
export const distanceBetween = ([lon1, lat1], [lon2, lat2]) => {
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS * Math.asin(Math.min(1, Math.sqrt(h)));
};

/**
 * Speed at each point in m/s. Uses the speed recorded in the file when there
 * is one (GPX 1.0 `<speed>`). Otherwise it is the distance covered over the
 * points up to `window` either side, divided by the time taken, which smooths
 * out GPS jitter. Null when there is no timing to go on.
 * @param {{ lon: number, lat: number, time: number | null, speed: number | null }[]} points
 * @param {number} [window]
 * @returns {(number | null)[]}
 */
export const pointSpeeds = (points, window = 2) => {
  // Running total of distance, so any stretch's length is one subtraction
  const travelled = [0];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    travelled.push(travelled[i - 1] + distanceBetween([a.lon, a.lat], [b.lon, b.lat]));
  }
  return points.map((p, i) => {
    if (p.speed !== null && p.speed !== undefined) return p.speed;
    const from = Math.max(0, i - window);
    const to = Math.min(points.length - 1, i + window);
    const start = points[from].time;
    const end = points[to].time;
    if (start === null || end === null || end <= start) return null;
    return (travelled[to] - travelled[from]) / ((end - start) / 1000);
  });
};
