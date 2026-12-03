// A GoPro video playing in the page drives the map.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import { createPlayer } from '../../src/lib/player.js';
import { routeStore } from '../../src/stores/routeStore.js';
import { clockStore } from '../../src/stores/clockStore.js';
import { readGoproRoute } from '../../src/lib/gopro.js';
import { createFakeMap, createFakeVideo, installFrameClock } from '../helpers/browser.js';
import { RIDE_START as R0, gpxFile, makeRide } from '../helpers/gpx.js';

// A clip whose GPS gets its first fix 12 s into the video, then logs a point
// a second: point i is at video time 12 + i s and ride time R0 + i s.
const FIRST_FIX = 12;
const ride = makeRide({ count: 120 });
const goproRoute = () => ({
  name: 'GX010001',
  hasTimes: true,
  droppedPoints: 0,
  videoDuration: 200,
  points: ride.coords.map(([lon, lat], i) => ({
    lon,
    lat,
    ele: 100,
    speed: 8,
    time: ride.times[i],
    videoTime: FIRST_FIX + i,
  })),
});

vi.mock('../../src/lib/gopro.js', async (importOriginal) => ({
  ...(await importOriginal()),
  readGoproRoute: vi.fn(),
}));

const route = () => get(routeStore);
const clock = () => get(clockStore);
const videoFile = (name = 'GX010001.MP4') => ({ name, size: 1 });

let map;
let frames;
let player;
let video;

beforeEach(async () => {
  readGoproRoute.mockReset();
  readGoproRoute.mockImplementation(async () => goproRoute());
  // jsdom has no object URLs
  URL.createObjectURL = vi.fn((file) => `blob:${file.name}`);
  URL.revokeObjectURL = vi.fn();
  map = createFakeMap();
  frames = installFrameClock();
  player = createPlayer(() => map);
  await player.loadFile(videoFile());
  video = createFakeVideo({ duration: 200 });
});

afterEach(() => {
  delete URL.createObjectURL;
  delete URL.revokeObjectURL;
});

describe('loading a GoPro video', () => {
  it('keeps the video for playing beside the map', () => {
    expect(route().videos).toEqual([
      {
        url: 'blob:GX010001.MP4',
        name: 'GX010001.MP4',
        syncedBy: 'gps',
        duration: 200,
        rideStart: R0 - FIRST_FIX * 1000,
        offset: 0,
      },
    ]);
  });

  it('syncs automatically: video 0:00 is 12 s before the first GPS fix', () => {
    expect(route().syncPoints).toEqual([{ videoTime: 0, rideTime: R0 - FIRST_FIX * 1000, rate: 1 }]);
  });

  it('waits for the video instead of playing on its own clock', () => {
    expect(route().paused).toBe(true);
    expect(frames.pending()).toBe(0);
    expect(clock()).toEqual({ videoTime: 0, rideTime: R0 - FIRST_FIX * 1000 });
    expect(map.marker()).toEqual(ride.coords[0]);
  });
});

describe('with the video attached', () => {
  beforeEach(() => player.setVideoElement(video));

  it('follows the video while it plays', () => {
    video.play();
    expect(route().paused).toBe(false);
    video.advance(20);
    frames.frames(1);
    expect(clock()).toEqual({ videoTime: 20, rideTime: R0 + 8000 });
    expect(route().position).toBe(8);
    video.advance(0.5);
    frames.frames(1);
    expect(map.marker()[0]).toBeCloseTo((ride.coords[8][0] + ride.coords[9][0]) / 2, 9);
  });

  it('stops following when the video pauses or ends', () => {
    video.play();
    video.pause();
    expect(route().paused).toBe(true);
    expect(frames.pending()).toBe(0);
    video.play();
    video.end();
    expect(route().paused).toBe(true);
  });

  it('follows the video’s own scrubber', () => {
    video.currentTime = 42; // fires 'seeked', as dragging the video's controls does
    expect(clock().videoTime).toBe(42);
    expect(route().position).toBe(30);
  });

  it('makes the app’s Play, Pause and Restart operate the video', () => {
    player.togglePause();
    expect(video.play).toHaveBeenCalledOnce();
    player.togglePause();
    expect(video.pause).toHaveBeenCalledOnce();
    video.advance(50);
    player.restart();
    expect(video.currentTime).toBe(0);
    expect(video.paused).toBe(false);
    expect(frames.pending()).toBe(1); // the follow loop, not the map's own clock
  });

  it('moves the video when the slider moves', () => {
    routeStore.update((s) => ({ ...s, position: 40 }));
    player.seek();
    expect(video.currentTime).toBe(FIRST_FIX + 40);
    expect(route().position).toBe(40);
  });

  it('moves the video to the point the slider was moved to', () => {
    player.seek(25);
    expect(video.currentTime).toBe(FIRST_FIX + 25);
    expect(route().position).toBe(25);
    player.seek(9999);
    expect(route().position).toBe(119);
  });

  it('moves the video for go-to-time, within the video', () => {
    player.seekVideoTime(30);
    expect(video.currentTime).toBe(30);
    expect(route().position).toBe(18);
    player.seekVideoTime(999);
    expect(video.currentTime).toBe(200);
    player.seekVideoTime(-5);
    expect(video.currentTime).toBe(0);
  });

  it('keeps the video still and moves the map when a sync point is nudged', () => {
    video.currentTime = 30;
    const [point] = route().syncPoints;
    player.setSyncPoints([{ ...point, rideTime: point.rideTime + 2000 }]);
    expect(video.currentTime).toBe(30);
    expect(route().position).toBe(20);
  });

  it('jumps the video to a newly added cut', () => {
    const [point] = route().syncPoints;
    player.setSyncPoints([point, { videoTime: 60, rideTime: R0 + 90000, rate: 1 }], 60);
    expect(video.currentTime).toBe(60);
    expect(route().position).toBe(90);
  });

  it('keeps Real-time on, since the video is the clock', () => {
    player.toggleRealTime(false);
    expect(route().realTime).toBe(true);
  });
});

describe('when the video goes away', () => {
  it('plays the map on its own clock again (e.g. the browser could not play it)', () => {
    player.setVideoElement(video);
    player.setVideoElement(null);
    player.togglePause();
    expect(video.play).not.toHaveBeenCalled();
    expect(route().paused).toBe(false);
    expect(frames.pending()).toBe(1);
  });

  it('lets go of the old video when another file is loaded', async () => {
    player.setVideoElement(video);
    await player.loadFile(gpxFile('ride.gpx', makeRide({ count: 10 }).text));
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:GX010001.MP4');
    expect(route().videos).toEqual([]);
    // Old video events no longer reach the player
    video.play();
    video.advance(30);
    video.currentTime = 30;
    expect(route().coords).toHaveLength(10);
    expect(clock().videoTime).not.toBe(30);
  });

  it('gives a newly loaded video its own URL', async () => {
    await player.loadFile(videoFile('GX020001.MP4'));
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:GX010001.MP4');
    expect(route().videos.map((v) => v.url)).toEqual(['blob:GX020001.MP4']);
  });
});
