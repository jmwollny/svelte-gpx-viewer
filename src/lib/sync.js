// Video sync points: how video time maps to ride time when the edit has cuts.
//
// Each point says: at `videoTime` seconds into the video, the map shows ride
// time `rideTime` (epoch ms), and from there each second of video covers
// `rate` seconds of ride (2 = footage sped up 2x). A point applies until the
// next one, so each cut in the edit is a new point. The first point also
// applies before its own video time, and the last point has no end.
//
// Pure functions: no DOM or Mapbox access.

/**
 * @typedef {{ videoTime: number, rideTime: number, rate: number }} SyncPoint
 */

const rideTimeInSegment = (point, videoTime) =>
  point.rideTime + (videoTime - point.videoTime) * point.rate * 1000;

/** A playback rate typed by the user, or null if it can't be used. */
export const parseRate = (value) => (Number.isFinite(value) && value > 0 ? value : null);

/** One point: video 0:00 is the start of the ride, at normal speed. */
export const defaultSyncPoints = (rideStart) => [{ videoTime: 0, rideTime: rideStart, rate: 1 }];

/**
 * Sync for a video whose route came from its own GPS (a GoPro clip): each
 * point knows both its time in the video and its GPS time, so the offset
 * between the two clocks is measured, not guessed. Uses the median so a
 * few odd samples can't skew it. GPS and camera clocks drift by well under
 * a millisecond over a chapter, so the rate is 1.
 * @param {{ time: number, videoTime: number }[]} points
 */
export const syncPointsFromVideo = (points) => {
  const offsets = points.map((p) => p.time - p.videoTime * 1000).sort((a, b) => a - b);
  const middle = Math.floor(offsets.length / 2);
  const median =
    offsets.length % 2 ? offsets[middle] : (offsets[middle - 1] + offsets[middle]) / 2;
  return [{ videoTime: 0, rideTime: Math.round(median), rate: 1 }];
};

/**
 * Checks and sorts sync points (by video time). Returns a clean copy, or null
 * if the list is empty or any point is malformed.
 * @param {unknown} points
 * @returns {SyncPoint[] | null}
 */
export const normalizeSyncPoints = (points) => {
  if (!Array.isArray(points) || points.length === 0) return null;
  const clean = [];
  for (const p of points) {
    if (
      !p ||
      !Number.isFinite(p.videoTime) ||
      !Number.isFinite(p.rideTime) ||
      !Number.isFinite(p.rate) ||
      p.rate <= 0
    ) {
      return null;
    }
    clean.push({ videoTime: p.videoTime, rideTime: p.rideTime, rate: p.rate });
  }
  return clean.sort((a, b) => a.videoTime - b.videoTime);
};

/**
 * Index of the sync point in force at `videoTime`.
 * @param {SyncPoint[]} points sorted by video time
 * @param {number} videoTime seconds
 */
export const segmentAtVideoTime = (points, videoTime) => {
  let index = 0;
  for (let i = 1; i < points.length; i++) {
    if (points[i].videoTime <= videoTime) index = i;
  }
  return index;
};

/**
 * Ride time (epoch ms, rounded to the ms) shown `videoTime` seconds into the video.
 * @param {number} videoTime seconds
 * @param {SyncPoint[]} points sorted by video time
 */
export const rideTimeAtVideoTime = (videoTime, points) =>
  Math.round(rideTimeInSegment(points[segmentAtVideoTime(points, videoTime)], videoTime));

/**
 * Video time (seconds) at which ride time `rideTime` (epoch ms) is shown.
 * If several parts of the video show it, returns the earliest. If no part
 * does (it was cut out of the edit), returns the video time whose ride time
 * is closest, usually the cut just after it.
 * @param {number} rideTime epoch ms
 * @param {SyncPoint[]} points sorted by video time
 */
export const videoTimeAtRideTime = (rideTime, points) => {
  let best = null;
  let bestDistance = Infinity;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const start = i === 0 ? -Infinity : p.videoTime;
    const end = i === points.length - 1 ? Infinity : points[i + 1].videoTime;
    const v = p.videoTime + (rideTime - p.rideTime) / (p.rate * 1000);
    if (v >= start && v < end) return v;
    const clamped = Math.min(Math.max(v, start), end);
    const distance = Math.abs(rideTimeInSegment(p, clamped) - rideTime);
    if (distance < bestDistance) {
      best = clamped;
      bestDistance = distance;
    }
  }
  return best;
};

/**
 * Video time at which the last sync point reaches the end of the ride, i.e.
 * when real-time playback should stop.
 * @param {SyncPoint[]} points sorted by video time
 * @param {number} rideEnd epoch ms
 */
export const videoEndTime = (points, rideEnd) => {
  const last = points[points.length - 1];
  return Math.max(last.videoTime, last.videoTime + (rideEnd - last.rideTime) / (last.rate * 1000));
};
