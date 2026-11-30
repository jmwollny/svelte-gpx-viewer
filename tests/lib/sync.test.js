import { describe, expect, it } from 'vitest';
import {
  defaultSyncPoints,
  normalizeSyncPoints,
  parseRate,
  syncPointsFromVideo,
  rideTimeAtVideoTime,
  segmentAtVideoTime,
  videoEndTime,
  videoTimeAtRideTime,
} from '../../src/lib/sync.js';
import { indexAtTime } from '../../src/lib/timeline.js';
import { RIDE_START as R0, makeRide } from '../helpers/gpx.js';

const S = 1000;

describe('a single default sync point', () => {
  const points = defaultSyncPoints(R0);

  it('shows the ride start at video 0:00 and plays at 1x', () => {
    expect(rideTimeAtVideoTime(0, points)).toBe(R0);
    expect(rideTimeAtVideoTime(90, points)).toBe(R0 + 90 * S);
    expect(videoTimeAtRideTime(R0 + 90 * S, points)).toBe(90);
  });

  it('extends before video 0:00', () => {
    expect(rideTimeAtVideoTime(-30, points)).toBe(R0 - 30 * S);
  });
});

describe('an edit with cuts', () => {
  // 0-5 min: ride 0-5 min. Cut to ride 30 min. At video 10 min, cut to ride 60 min at 2x.
  const points = normalizeSyncPoints([
    { videoTime: 600, rideTime: R0 + 3600 * S, rate: 2 },
    { videoTime: 0, rideTime: R0, rate: 1 },
    { videoTime: 300, rideTime: R0 + 1800 * S, rate: 1 },
  ]);

  it('sorts points by video time', () => {
    expect(points.map((p) => p.videoTime)).toEqual([0, 300, 600]);
  });

  it('finds the point in force at a video time', () => {
    expect(segmentAtVideoTime(points, -5)).toBe(0);
    expect(segmentAtVideoTime(points, 299.9)).toBe(0);
    expect(segmentAtVideoTime(points, 300)).toBe(1);
    expect(segmentAtVideoTime(points, 9999)).toBe(2);
  });

  it('maps video time to ride time, jumping at each cut', () => {
    expect(rideTimeAtVideoTime(299.9, points)).toBe(R0 + 299.9 * S);
    expect(rideTimeAtVideoTime(300, points)).toBe(R0 + 1800 * S);
    expect(rideTimeAtVideoTime(700, points)).toBe(R0 + 3800 * S); // 2x
  });

  it('maps ride time back to video time', () => {
    expect(videoTimeAtRideTime(R0 + 100 * S, points)).toBe(100);
    expect(videoTimeAtRideTime(R0 + 1900 * S, points)).toBe(400);
    expect(videoTimeAtRideTime(R0 + 3800 * S, points)).toBe(700);
    expect(videoTimeAtRideTime(R0 - 10 * S, points)).toBe(-10);
  });

  it('sends ride times that were cut out of the edit to the cut after them', () => {
    expect(videoTimeAtRideTime(R0 + 1000 * S, points)).toBe(300);
    expect(videoTimeAtRideTime(R0 + 2500 * S, points)).toBe(600);
  });

  it('works out when the video reaches the end of the ride', () => {
    expect(videoEndTime(points, R0 + 4000 * S)).toBe(800);
    expect(videoEndTime(points, R0 + 1000 * S)).toBe(600); // last point starts after the end
  });

  it('picks the earliest video time when the edit shows a stretch twice', () => {
    const flashback = normalizeSyncPoints([
      { videoTime: 0, rideTime: R0, rate: 1 },
      { videoTime: 100, rideTime: R0 + 50 * S, rate: 1 },
    ]);
    expect(videoTimeAtRideTime(R0 + 60 * S, flashback)).toBe(60);
  });
});

describe('slider round trip on a real-length ride', () => {
  it('lands a point back on itself, or on a cut if it was cut out', () => {
    const { times } = makeRide({ count: 2000, stops: [{ after: 700, seconds: 900 }] });
    const points = normalizeSyncPoints([
      { videoTime: -12.5, rideTime: times[0] + 60 * S, rate: 3 },
      { videoTime: 200, rideTime: times[900], rate: 7.3 },
      { videoTime: 500.25, rideTime: times[1500] + 123, rate: 0.5 },
    ]);
    let exact = 0;
    times.forEach((time, i) => {
      const v = videoTimeAtRideTime(time, points);
      if (rideTimeAtVideoTime(v, points) === time) {
        exact++;
        expect(indexAtTime(times, rideTimeAtVideoTime(v, points))).toBe(indexAtTime(times, time));
      } else {
        expect(points.some((p) => p.videoTime === v), `point ${i}`).toBe(true);
      }
    });
    expect(exact).toBeGreaterThan(1000);
  });
});

describe('normalizeSyncPoints', () => {
  it.each([null, [], [{}], 'nope', [{ videoTime: 0, rideTime: R0, rate: 0 }], [{ videoTime: 'x', rideTime: R0, rate: 1 }], [{ videoTime: 0, rideTime: NaN, rate: 1 }]])(
    'rejects %j',
    (bad) => expect(normalizeSyncPoints(bad)).toBeNull()
  );

  it('drops unknown fields', () => {
    expect(normalizeSyncPoints([{ videoTime: 1, rideTime: 2, rate: 3, extra: 'x' }])).toEqual([
      { videoTime: 1, rideTime: 2, rate: 3 },
    ]);
  });
});

describe('syncPointsFromVideo', () => {
  // GPS time and video time for points 0.2 s apart, first fix 12 s into the video
  const points = Array.from({ length: 50 }, (_, i) => ({
    videoTime: 12 + i * 0.2,
    time: R0 + i * 200,
  }));

  it('puts video 0:00 at the GPS time that matches it', () => {
    expect(syncPointsFromVideo(points)).toEqual([{ videoTime: 0, rideTime: R0 - 12000, rate: 1 }]);
  });

  it('ignores a few samples with odd times', () => {
    const noisy = points.map((p, i) => (i % 10 === 0 ? { ...p, time: p.time + 60000 } : p));
    expect(syncPointsFromVideo(noisy)[0].rideTime).toBe(R0 - 12000);
  });

  it('maps every point back onto itself', () => {
    const sync = syncPointsFromVideo(points);
    for (const p of points) expect(rideTimeAtVideoTime(p.videoTime, sync)).toBe(p.time);
  });

  it('takes the middle of an even number of offsets', () => {
    const two = [
      { videoTime: 0, time: 1000 },
      { videoTime: 0, time: 3000 },
    ];
    expect(syncPointsFromVideo(two)[0].rideTime).toBe(2000);
  });
});

describe('parseRate', () => {
  it('accepts positive finite numbers only', () => {
    expect(parseRate(2)).toBe(2);
    expect(parseRate(0.25)).toBe(0.25);
    for (const bad of [0, -1, null, undefined, NaN, Infinity, '2']) expect(parseRate(bad)).toBeNull();
  });
});
