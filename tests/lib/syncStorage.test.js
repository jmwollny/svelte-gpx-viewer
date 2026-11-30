import { describe, expect, it, vi } from 'vitest';
import {
  loadSyncPoints,
  loadTimeZone,
  saveSyncPoints,
  saveTimeZone,
} from '../../src/lib/syncStorage.js';

const timesA = [1000, 2000, 3000];
const timesB = [1000, 2000, 3000, 4000];
const points = [{ videoTime: 0, rideTime: 1000, rate: 2 }];

describe('sync point storage', () => {
  it('saves and loads per ride', () => {
    saveSyncPoints(timesA, points);
    expect(loadSyncPoints(timesA)).toEqual(points);
    expect(loadSyncPoints(timesB)).toBeNull(); // a different ride
  });

  it('ignores missing, corrupt or invalid entries', () => {
    expect(loadSyncPoints(timesA)).toBeNull();
    localStorage.setItem('gpx-viewer:sync:1000:3', '{not json');
    expect(loadSyncPoints(timesA)).toBeNull();
    localStorage.setItem('gpx-viewer:sync:1000:3', JSON.stringify([{ videoTime: 0, rideTime: 1, rate: 0 }]));
    expect(loadSyncPoints(timesA)).toBeNull();
  });

  it('saves and loads the ride-clock time zone per ride', () => {
    expect(loadTimeZone(timesA)).toBeNull();
    saveTimeZone(timesA, 'Europe/Paris');
    expect(loadTimeZone(timesA)).toBe('Europe/Paris');
    expect(loadTimeZone(timesB)).toBeNull();
    expect(loadSyncPoints(timesA)).toBeNull(); // stored separately from sync points
  });

  it('ignores a saved time zone the browser does not know', () => {
    localStorage.setItem('gpx-viewer:tz:1000:3', JSON.stringify('Mars/Olympus'));
    expect(loadTimeZone(timesA)).toBeNull();
  });

  it('does not throw when storage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    expect(() => saveSyncPoints(timesA, points)).not.toThrow();
  });
});
