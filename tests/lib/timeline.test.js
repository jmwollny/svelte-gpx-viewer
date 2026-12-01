import { describe, expect, it } from 'vitest';
import { STOP_GAP, indexAtTime, positionAtTime, skipStop } from '../../src/lib/timeline.js';
import { makeRide } from '../helpers/gpx.js';

describe('indexAtTime', () => {
  const t = [0, 10, 10, 20, 100];

  it('returns the last point recorded at or before the time', () => {
    expect(indexAtTime(t, 9)).toBe(0);
    expect(indexAtTime(t, 10)).toBe(2); // last of equal times
    expect(indexAtTime(t, 50)).toBe(3);
    expect(indexAtTime(t, 100)).toBe(4);
  });

  it('clamps to the route', () => {
    expect(indexAtTime(t, -5)).toBe(0);
    expect(indexAtTime(t, 999)).toBe(4);
    expect(indexAtTime([5], 1)).toBe(0);
    expect(indexAtTime([5], 9)).toBe(0);
  });

  it('follows the real timestamps across stops (no drift)', () => {
    const { times } = makeRide({ count: 300, stops: [{ after: 50, seconds: 1200 }, { after: 200, seconds: 45 }] });
    times.forEach((time, i) => expect(times[indexAtTime(times, time)]).toBe(time, `point ${i}`));
    for (let tt = times[0]; tt < times[times.length - 1]; tt += 997) {
      const j = indexAtTime(times, tt);
      expect(times[j] <= tt && times[j + 1] > tt).toBe(true);
    }
  });
});

describe('positionAtTime', () => {
  const t = [0, 10, 10, 20, 100];
  const c = [[0, 0], [1, 1], [1, 1], [2, 2], [10, 10]];

  it('interpolates between the points either side', () => {
    expect(positionAtTime(t, c, 5)).toEqual({ index: 0, lngLat: [0.5, 0.5] });
    expect(positionAtTime(t, c, 60).lngLat).toEqual([6, 6]);
  });

  it('stays on the first or last point outside the ride', () => {
    expect(positionAtTime(t, c, -1)).toEqual({ index: 0, lngLat: [0, 0] });
    expect(positionAtTime(t, c, 1000)).toEqual({ index: 4, lngLat: [10, 10] });
  });
});

describe('skipStop', () => {
  // Points a second apart, with a 108 s stop after the first and a 20 s pause later
  const times = [0, 108000, 109000, 110000, 130000, 131000];

  it('jumps from inside a stop to where riding starts again', () => {
    expect(skipStop(times, 5000)).toBe(108000);
    expect(skipStop(times, 0)).toBe(108000);
  });

  it('leaves short pauses alone (under 30 s)', () => {
    expect(skipStop(times, 115000)).toBe(115000);
  });

  it('leaves times outside a stop, and after the last point, alone', () => {
    expect(skipStop(times, 108500)).toBe(108500);
    expect(skipStop(times, 200000)).toBe(200000);
    expect(skipStop(times, -5000)).toBe(-5000);
  });

  it('counts a gap of exactly 30 s as a stop', () => {
    expect(STOP_GAP).toBe(30000);
    expect(skipStop([0, 30000], 1000)).toBe(30000);
    expect(skipStop([0, 29999], 1000)).toBe(1000);
  });
});
