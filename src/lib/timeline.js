// Maps a moment in the ride to a place on the route, using each point's own
// timestamp. Stops and auto-pause gaps are kept, so the marker stays where you
// actually were at that time.

/**
 * Index of the last point recorded at or before `t`, clamped to the route.
 * @param {number[]} times non-decreasing timestamps (ms)
 * @param {number} t
 */
export const indexAtTime = (times, t) => {
  const last = times.length - 1;
  if (last <= 0 || t <= times[0]) return 0;
  if (t >= times[last]) return last;
  let lo = 0;
  let hi = last;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (times[mid] <= t) lo = mid;
    else hi = mid - 1;
  }
  return lo;
};

/**
 * Position at time `t`, interpolated between the two points either side of it
 * so the marker moves smoothly between GPS fixes.
 * @param {number[]} times non-decreasing timestamps (ms), one per coordinate
 * @param {[number, number][]} coords [lon, lat] pairs
 * @param {number} t
 * @returns {{ index: number, lngLat: [number, number] }}
 */
export const positionAtTime = (times, coords, t) => {
  const index = indexAtTime(times, t);
  const a = coords[index];
  const next = index + 1;
  if (next >= coords.length) return { index, lngLat: a };
  const span = times[next] - times[index];
  const f = span > 0 ? Math.min(Math.max((t - times[index]) / span, 0), 1) : 0;
  const b = coords[next];
  return { index, lngLat: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f] };
};
