// Loading a GPX file on top of another must reset everything.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import { createPlayer } from '../../src/lib/player.js';
import { routeStore } from '../../src/stores/routeStore.js';
import { clockStore } from '../../src/stores/clockStore.js';
import { DEFAULT_PITCH, DEFAULT_ZOOM, REALTIME_ZOOM } from '../../src/lib/camera.js';
import { createFakeMap, installFrameClock } from '../helpers/browser.js';
import { RIDE_START, gpxFile, makeRide, makeUntimedRide } from '../helpers/gpx.js';

const route = () => get(routeStore);
const clock = () => get(clockStore);

const rideA = makeRide({ count: 400, name: 'Ride A' });
const rideB = makeRide({ count: 900, name: 'Ride B', start: RIDE_START + 86400000 });

let map;
let frameClock;
let player;

beforeEach(async () => {
  map = createFakeMap();
  frameClock = installFrameClock();
  player = createPlayer(() => map);

  // Load ride A and dirty every piece of state
  await player.loadGpxFile(gpxFile('a.gpx', rideA.text));
  frameClock.frames(30);
  player.setSyncPoints(
    [
      { videoTime: 0, rideTime: rideA.times[0], rate: 1 },
      { videoTime: 60, rideTime: rideA.times[200], rate: 4 },
    ],
    60
  );
  player.zoomBy(2);
  player.setView({ pitch: 0, zoom: 12 });
  player.toggleRealTime(false); // step playback, still playing
  frameClock.frames(20);
  map.moves.length = 0;
});

describe('loading ride B over ride A', () => {
  beforeEach(() => player.loadGpxFile(gpxFile('b.gpx', rideB.text)));

  it('replaces the route and bumps loadId', () => {
    expect(route()).toMatchObject({ loadId: 2, name: 'Ride B', position: 0 });
    expect(route().coords).toEqual(rideB.coords);
    expect(route().timestamps).toEqual(rideB.times);
    expect(route().elevations).toHaveLength(rideB.coords.length);
    expect(route().speeds).toHaveLength(rideB.coords.length);
    expect(route().longLat).toEqual(rideB.coords[0]);
  });

  it('resets real-time, zoom and pitch', () => {
    expect(route()).toMatchObject({ realTime: true, zoom: REALTIME_ZOOM, pitch: DEFAULT_PITCH });
  });

  it('gives ride B its own default sync point and clears the clock', () => {
    expect(route().syncPoints).toEqual([{ videoTime: 0, rideTime: rideB.times[0], rate: 1 }]);
    expect(clock()).toEqual({ videoTime: null, rideTime: null });
  });

  it('redraws the line and marker at the start of ride B', () => {
    expect(map.line()).toEqual([rideB.coords[0]]);
    expect(map.marker()).toEqual(rideB.coords[0]);
  });

  it('jumps the camera straight to ride B with rotation cleared', () => {
    expect(map.moves[0]).toEqual({
      kind: 'jump',
      center: rideB.coords[0],
      zoom: REALTIME_ZOOM,
      pitch: DEFAULT_PITCH,
      bearing: 0,
    });
    expect(map.moves.some((m) => m.kind === 'ease')).toBe(false);
  });

  it('replaces ride A’s playback loop with a single new one', () => {
    expect(frameClock.pending()).toBe(1);
    expect(route().paused).toBe(false);
    frameClock.frames(1);
    expect(clock()).toEqual({ videoTime: 0.016, rideTime: rideB.times[0] + 16 });
  });
});

describe('loading ride A again', () => {
  it('restores only its saved sync points; everything else starts fresh', async () => {
    await player.loadGpxFile(gpxFile('b.gpx', rideB.text));
    await player.loadGpxFile(gpxFile('a.gpx', rideA.text));
    expect(route().loadId).toBe(3);
    expect(route().syncPoints.map((p) => p.videoTime)).toEqual([0, 60]);
    expect(route()).toMatchObject({ zoom: REALTIME_ZOOM, pitch: DEFAULT_PITCH, position: 0 });
    expect(clock()).toEqual({ videoTime: null, rideTime: null });
  });
});

describe('loading a file without timestamps over a timed ride', () => {
  it('switches to untimed step playback with no sync', async () => {
    await player.loadGpxFile(gpxFile('plain.gpx', makeUntimedRide(4)));
    expect(route()).toMatchObject({ realTime: false, timestamps: [], syncPoints: [], zoom: DEFAULT_ZOOM });
    frameClock.frames(10);
    expect(map.line()).toHaveLength(4);
    expect(clock()).toEqual({ videoTime: null, rideTime: null });
  });
});

describe('a failed load', () => {
  it('leaves the current ride playing untouched', async () => {
    const before = route();
    const pending = frameClock.pending();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await expect(player.loadGpxFile(gpxFile('empty.gpx', '<gpx></gpx>'))).rejects.toThrow();
    expect(route()).toBe(before);
    expect(frameClock.pending()).toBe(pending);
  });
});
