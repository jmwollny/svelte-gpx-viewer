import { describe, expect, it } from 'vitest';
import { distanceBetween, pointSpeeds } from '../../src/lib/metrics.js';

describe('distanceBetween', () => {
  it('measures great-circle distance in metres', () => {
    expect(distanceBetween([0, 0], [0, 0])).toBe(0);
    // One degree of latitude is about 111.2 km
    expect(distanceBetween([0, 51], [0, 52])).toBeCloseTo(111195, -1);
    // London to Paris is about 344 km
    expect(distanceBetween([-0.1278, 51.5074], [2.3522, 48.8566]) / 1000).toBeCloseTo(343.5, 0);
  });
});

// Points 10 m apart going north (10 m is 0.0000899322 degrees of latitude)
const north = (count, secondsApart, { speed = null, time = true } = {}) =>
  Array.from({ length: count }, (_, i) => ({
    lon: 0,
    lat: 51 + i * 0.0000899322,
    time: time ? i * secondsApart * 1000 : null,
    speed,
  }));

describe('pointSpeeds', () => {
  it('uses the speed recorded in the file when there is one', () => {
    expect(pointSpeeds(north(3, 1, { speed: 7.5 }))).toEqual([7.5, 7.5, 7.5]);
  });

  it('works out speed from distance and time otherwise', () => {
    for (const s of pointSpeeds(north(10, 2))) expect(s).toBeCloseTo(5, 3); // 10 m per 2 s
  });

  it('smooths over the points either side', () => {
    const points = north(5, 1);
    points[2].lat += 0.0000899322; // one 20 m jump in the middle
    const speeds = pointSpeeds(points);
    expect(speeds[2]).toBeCloseTo(10, 0); // 40 m over 4 s, not 20 m/s
  });

  it('is null without timestamps or with no time passing', () => {
    expect(pointSpeeds(north(3, 1, { time: false }))).toEqual([null, null, null]);
    expect(pointSpeeds(north(1, 1))).toEqual([null]);
  });
});
