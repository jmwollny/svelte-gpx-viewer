import { describe, expect, it } from 'vitest';
import { buildPlaylist, clipAt, playlistDuration, playlistSyncPoints } from '../../src/lib/playlist.js';
import { rideTimeAtVideoTime, videoTimeAtRideTime } from '../../src/lib/sync.js';

const R0 = Date.parse('2024-07-20T10:00:00Z');
// Three chapters of one recording, chosen out of order. Chapter 2 starts 1 s
// after chapter 1 ends; chapter 3 is a separate recording 10 minutes later.
const clips = [
  { name: 'GX020001.MP4', duration: 300, rideStart: R0 + 301000 },
  { name: 'GX030001.MP4', duration: 120, rideStart: R0 + 1200000 },
  { name: 'GX010001.MP4', duration: 300, rideStart: R0 },
];
const playlist = buildPlaylist(clips);

describe('buildPlaylist', () => {
  it('puts clips in recording order, end to end', () => {
    expect(playlist.map((c) => [c.name, c.offset])).toEqual([
      ['GX010001.MP4', 0],
      ['GX020001.MP4', 300],
      ['GX030001.MP4', 600],
    ]);
    expect(playlistDuration(playlist)).toBe(720);
  });

  it('leaves the clips passed in unchanged', () => {
    expect(clips[0]).not.toHaveProperty('offset');
  });

  it('is empty for no clips', () => {
    expect(buildPlaylist([])).toEqual([]);
    expect(playlistDuration([])).toBe(0);
  });
});

describe('clipAt', () => {
  it('finds the clip and the time within it', () => {
    expect(clipAt(playlist, 0)).toEqual({ index: 0, localTime: 0 });
    expect(clipAt(playlist, 299.5)).toEqual({ index: 0, localTime: 299.5 });
    expect(clipAt(playlist, 300)).toEqual({ index: 1, localTime: 0 });
    expect(clipAt(playlist, 650)).toEqual({ index: 2, localTime: 50 });
  });

  it('clamps to the playlist', () => {
    expect(clipAt(playlist, -10)).toEqual({ index: 0, localTime: 0 });
    expect(clipAt(playlist, 9999)).toEqual({ index: 2, localTime: 120 });
  });
});

describe('playlistSyncPoints', () => {
  const sync = playlistSyncPoints(playlist);

  it('gives each clip a sync point at its own start time', () => {
    expect(sync).toEqual([
      { videoTime: 0, rideTime: R0, rate: 1 },
      { videoTime: 300, rideTime: R0 + 301000, rate: 1 },
      { videoTime: 600, rideTime: R0 + 1200000, rate: 1 },
    ]);
  });

  it('skips the gaps between clips, like cuts in an edit', () => {
    expect(rideTimeAtVideoTime(299, sync)).toBe(R0 + 299000);
    expect(rideTimeAtVideoTime(300, sync)).toBe(R0 + 301000); // the 1 s gap between chapters
    expect(rideTimeAtVideoTime(610, sync)).toBe(R0 + 1210000); // 10 minutes not filmed
    expect(videoTimeAtRideTime(R0 + 800000, sync)).toBe(600); // a moment not filmed: the next clip
  });
});
