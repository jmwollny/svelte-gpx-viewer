// Several GoPro clips (chapters) playing one after another.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import { createPlayer } from '../../src/lib/player.js';
import { routeStore } from '../../src/stores/routeStore.js';
import { clockStore } from '../../src/stores/clockStore.js';
import { settingsStore } from '../../src/stores/settingsStore.js';
import { readGoproRoute, readGoproSync } from '../../src/lib/gopro.js';
import { createFakeMap, createFakeVideo, installFrameClock } from '../helpers/browser.js';
import { RIDE_START as R0, gpxFile, makeRide } from '../helpers/gpx.js';

vi.mock('../../src/lib/gopro.js', async (importOriginal) => ({
  ...(await importOriginal()),
  readGoproRoute: vi.fn(),
  readGoproSync: vi.fn(),
}));

// One recording split into two 100 s chapters. The GPS logs a point a second
// from video 0:00; chapter 2 starts 1 s after chapter 1 ends.
const chapter = (name, start, count = 100) => ({
  name,
  hasTimes: true,
  droppedPoints: 0,
  device: 'HERO9 Black',
  videoDuration: count,
  points: Array.from({ length: count }, (_, i) => ({
    lon: -3 + (start - R0) / 1e7 + i * 0.0001,
    lat: 54.5,
    ele: 100,
    speed: 8,
    time: start + i * 1000,
    videoTime: i,
  })),
});
const CH2_START = R0 + 101000;
const routes = {
  'GX010001.MP4': chapter('GX010001', R0),
  'GX020001.MP4': chapter('GX020001', CH2_START),
};
const file = (name) => ({ name, size: 1 });
const chapters = () => [file('GX020001.MP4'), file('GX010001.MP4')]; // chosen out of order

const route = () => get(routeStore);
const clock = () => get(clockStore);

let map;
let frames;
let player;
let video;

beforeEach(() => {
  readGoproRoute.mockReset();
  readGoproRoute.mockImplementation(async (f) => routes[f.name]);
  readGoproSync.mockReset();
  URL.createObjectURL = vi.fn((f) => `blob:${f.name}`);
  URL.revokeObjectURL = vi.fn();
  map = createFakeMap();
  frames = installFrameClock();
  player = createPlayer(() => map);
  video = createFakeVideo({ duration: 100 });
});

afterEach(() => {
  delete URL.createObjectURL;
  delete URL.revokeObjectURL;
});

describe('loading the chapters of a recording', () => {
  beforeEach(() => {
    settingsStore.update((s) => ({ ...s, elevationSource: 'file' })); // chosen before
    return player.loadFile(chapters());
  });

  it('joins their GPS into one route, in time order', () => {
    expect(route().name).toBe('GX010001 + 1 more');
    expect(route().coords).toHaveLength(200);
    expect(route().timestamps[0]).toBe(R0);
    expect(route().timestamps[100]).toBe(CH2_START);
  });

  it('plays them one after another, synced per chapter', () => {
    expect(route().videos.map((v) => [v.name, v.offset, v.duration])).toEqual([
      ['GX010001.MP4', 0, 100],
      ['GX020001.MP4', 100, 100],
    ]);
    expect(route().syncPoints).toEqual([
      { videoTime: 0, rideTime: R0, rate: 1 },
      { videoTime: 100, rideTime: CH2_START, rate: 1 },
    ]);
  });

  it('switches elevation to map terrain', () => {
    expect(get(settingsStore).elevationSource).toBe('terrain');
  });

  it('refuses a mix of GPX and video files', async () => {
    await expect(
      player.loadFile([file('GX010001.MP4'), gpxFile('ride.gpx', makeRide({ count: 3 }).text)])
    ).rejects.toThrow('choose one GPX file, or one or more GoPro videos');
  });

  it('names the chapter that could not be read', async () => {
    readGoproRoute.mockImplementation(async (f) => {
      if (f.name === 'GX020001.MP4') throw new Error('the GPS had no fix in this video');
      return routes[f.name];
    });
    await expect(player.loadFile(chapters())).rejects.toThrow('GX020001.MP4: the GPS had no fix in this video');
  });
});

describe('playing across chapters', () => {
  beforeEach(async () => {
    await player.loadFile(chapters());
    player.setVideoElement(video);
  });

  it('starts with the first chapter in the video', () => {
    expect(video.src).toBe('blob:GX010001.MP4');
    expect(route().activeVideo).toBe(0);
  });

  it('moves on to the next chapter when one ends, without stopping', () => {
    video.play();
    video.advance(99.5); // the last moment of chapter 1
    frames.frames(1);
    expect(route().position).toBe(99);
    video.end();
    expect(video.src).toBe('blob:GX020001.MP4');
    expect(route().activeVideo).toBe(1);
    expect(video.paused).toBe(false);
    expect(route().paused).toBe(false);
    video.advance(10);
    frames.frames(1);
    expect(clock().videoTime).toBe(110);
    expect(clock().rideTime).toBe(CH2_START + 10000);
    expect(route().position).toBe(110);
  });

  it('waits for the next chapter to load before following it', () => {
    const slow = createFakeVideo({ duration: 100, deferLoad: true });
    player.setVideoElement(slow);
    slow.finishLoading();
    slow.play();
    slow.advance(100);
    slow.end();
    expect(slow.src).toBe('blob:GX020001.MP4');
    frames.frames(3); // still loading: the map holds its place
    expect(route().paused).toBe(false);
    slow.finishLoading();
    expect(slow.paused).toBe(false);
    expect(slow.currentTime).toBe(0);
  });

  it('stops at the end of the last chapter', () => {
    player.seekVideoTime(150);
    video.play();
    video.end();
    expect(route().paused).toBe(true);
    expect(video.sources.at(-1)).toBe('blob:GX020001.MP4');
  });

  it('jumps to the right chapter for go-to-time and the slider', () => {
    player.seekVideoTime(130);
    expect(video.src).toBe('blob:GX020001.MP4');
    expect(video.currentTime).toBe(30);
    expect(route().position).toBe(130);

    routeStore.update((s) => ({ ...s, position: 40 }));
    player.seek();
    expect(video.src).toBe('blob:GX010001.MP4');
    expect(video.currentTime).toBe(40);
  });

  it('keeps playing when a seek changes chapter', () => {
    video.play();
    player.seekVideoTime(150);
    expect(video.paused).toBe(false);
    expect(route().paused).toBe(false);
  });

  it('restarts from the first chapter', () => {
    player.seekVideoTime(150);
    player.restart();
    expect(video.src).toBe('blob:GX010001.MP4');
    expect(video.currentTime).toBe(0);
    expect(video.paused).toBe(false);
  });

  it('follows the video’s own scrubber within the current chapter', () => {
    player.seekVideoTime(120);
    video.currentTime = 50; // dragging the video's controls, in chapter 2
    expect(clock().videoTime).toBe(150);
  });
});

describe('adding chapters to a Karoo ride', () => {
  const karoo = makeRide({ count: 600 }); // 10 minutes

  beforeEach(async () => {
    await player.loadFile(gpxFile('karoo.gpx', karoo.text));
    readGoproSync.mockImplementation(async (f) =>
      f.name === 'GX010001.MP4'
        ? { method: 'gps', rideStart: R0 + 60000, duration: 100 }
        : { method: 'camera-clock', rideStart: R0 + 161000, duration: 100 }
    );
  });

  it('switches elevation to map terrain, as the Karoo altimeter drifts too', async () => {
    settingsStore.update((s) => ({ ...s, elevationSource: 'file' }));
    await player.attachVideo(chapters());
    expect(get(settingsStore).elevationSource).toBe('terrain');
  });

  it('leaves the elevation choice alone if the clips cannot be added', async () => {
    settingsStore.update((s) => ({ ...s, elevationSource: 'file' }));
    readGoproSync.mockRejectedValue(new Error('no GoPro telemetry'));
    await expect(player.attachVideo(chapters())).rejects.toThrow();
    expect(get(settingsStore).elevationSource).toBe('file');
  });

  it('plays them in order along the ride, each placed by its own sync', async () => {
    expect(await player.attachVideo(chapters())).toEqual(['camera-clock', 'gps']);
    expect(route().coords).toEqual(karoo.coords);
    expect(route().videos.map((v) => [v.name, v.offset, v.syncedBy])).toEqual([
      ['GX010001.MP4', 0, 'gps'],
      ['GX020001.MP4', 100, 'camera-clock'],
    ]);
    expect(route().syncPoints).toEqual([
      { videoTime: 0, rideTime: R0 + 60000, rate: 1 },
      { videoTime: 100, rideTime: R0 + 161000, rate: 1 },
    ]);
  });

  it('names a chapter recorded outside the ride', async () => {
    readGoproSync.mockImplementation(async (f) => ({
      method: 'gps',
      rideStart: f.name === 'GX020001.MP4' ? R0 + 86400000 : R0,
      duration: 100,
    }));
    await expect(player.attachVideo(chapters())).rejects.toThrow(/^GX020001\.MP4: it was recorded/);
  });

  it('can remove the videos, going back to the ride’s own sync', async () => {
    await player.attachVideo(chapters());
    player.detachVideos();
    expect(route().videos).toEqual([]);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:GX010001.MP4');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:GX020001.MP4');
    expect(route().syncPoints).toEqual([{ videoTime: 0, rideTime: R0, rate: 1 }]);
  });
});
