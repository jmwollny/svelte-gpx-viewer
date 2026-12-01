import { beforeEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import { createPlayer } from '../../src/lib/player.js';
import { routeStore } from '../../src/stores/routeStore.js';
import { clockStore } from '../../src/stores/clockStore.js';
import { terrainStore } from '../../src/stores/terrainStore.js';
import { settingsStore } from '../../src/stores/settingsStore.js';
import { indexAtTime } from '../../src/lib/timeline.js';
import { DEFAULT_PITCH, DEFAULT_ZOOM, REALTIME_ZOOM, defaultView } from '../../src/lib/camera.js';
import { createFakeMap, installFrameClock } from '../helpers/browser.js';
import { gpxFile, makeRide, makeUntimedRide } from '../helpers/gpx.js';

const route = () => get(routeStore);
const clock = () => get(clockStore);

// 10 minutes at 1 Hz with a 20-minute café stop after point 300
const ride = makeRide({ count: 600, stops: [{ after: 300, seconds: 1200 }] });
const ts = ride.times;

let map;
let clockHand;
let player;

beforeEach(async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  map = createFakeMap();
  clockHand = installFrameClock();
  player = createPlayer(() => map);
});

const load = (text = ride.text, name = 'ride.gpx') => player.loadFile(gpxFile(name, text));

describe('loading a GPX file', () => {
  it('starts real-time playback from video 0:00 at the ride start', async () => {
    await load();
    const s = route();
    expect(s).toMatchObject({ name: 'Test ride', paused: false, realTime: true, position: 0, loadId: 1 });
    expect(s.coords).toEqual(ride.coords);
    expect(s.timestamps).toEqual(ts);
    expect(s.syncPoints).toEqual([{ videoTime: 0, rideTime: ts[0], rate: 1 }]);
    expect(s.zoom).toBe(REALTIME_ZOOM);
    expect(s.elevations.slice(0, 3)).toEqual([100, 101, 102]);
    expect(s.speeds.every((v) => v === 5)).toBe(true); // from <speed> in the file
    expect(map.line()).toEqual([ride.coords[0]]);
    expect(map.marker()).toEqual(ride.coords[0]);
  });

  it('starts with the same view that Reset zoom returns to', async () => {
    await load();
    const loaded = { zoom: route().zoom, pitch: route().pitch };
    expect(loaded).toEqual(defaultView(true));
    player.zoomBy(-2);
    player.setView({ pitch: 10 });
    player.resetView();
    expect({ zoom: route().zoom, pitch: route().pitch }).toEqual(loaded);
  });

  it('throws a readable error and leaves state alone for a bad file', async () => {
    await expect(load('<gpx><trk>')).rejects.toThrow(/not valid XML/);
    await expect(load('<gpx></gpx>')).rejects.toThrow(/no track points/);
    expect(route().loadId).toBe(0);
  });

  it('plays a file without timestamps one point per frame', async () => {
    await load(makeUntimedRide(4), 'plain.gpx');
    expect(route()).toMatchObject({ realTime: false, name: 'plain.gpx', zoom: DEFAULT_ZOOM, syncPoints: [] });
    clockHand.frames(10);
    expect(route().paused).toBe(true);
    expect(map.line()).toHaveLength(4);
  });
});

describe('real-time playback', () => {
  beforeEach(() => load());

  it('advances the video clock by frame time and places the marker by timestamp', () => {
    clockHand.frames(63, 16); // ~1 s
    expect(clock().videoTime).toBeCloseTo(1.008, 9);
    expect(clock().rideTime).toBe(ts[0] + 1008);
    expect(route().position).toBe(indexAtTime(ts, clock().rideTime));
    expect(map.line()).toHaveLength(route().position + 1);
    expect(map.lastMove().kind).toBe('jump');
  });

  it('interpolates the marker between GPS points', () => {
    clockHand.frames(1, 500);
    const [a, b] = ride.coords;
    expect(map.marker()[0]).toBeCloseTo(a[0] + (b[0] - a[0]) * 0.5, 9);
  });

  it('keeps the marker still during a stop instead of drifting', () => {
    // 10 minutes into the video is during the stop (points 300-301 are 20 min apart)
    player.seekVideoTime(600);
    expect(route().position).toBe(300);
    player.seekVideoTime(1400);
    expect(route().position).toBe(300);
    player.seekVideoTime(1501);
    expect(route().position).toBe(301);
  });

  it('pauses on the exact moment and resumes from it', () => {
    clockHand.frames(30);
    player.togglePause();
    expect(route().paused).toBe(true);
    expect(clockHand.pending()).toBe(0);
    const at = clock().videoTime;
    clockHand.frames(10);
    expect(clock().videoTime).toBe(at);
    player.togglePause();
    clockHand.frames(1, 16);
    expect(clock().videoTime).toBeCloseTo(at + 0.016, 9);
  });

  it('seeks from the slider, trimming the line back', () => {
    player.seekVideoTime(200);
    player.stop();
    routeStore.update((s) => ({ ...s, position: 50 }));
    player.seek();
    expect(clock().rideTime).toBe(ts[50]);
    expect(map.line()).toHaveLength(51);
  });

  it('restarts from video 0:00', () => {
    clockHand.frames(100);
    player.restart();
    clockHand.frames(1);
    expect(clock().videoTime).toBeCloseTo(0.016, 9);
    expect(route().paused).toBe(false);
  });

  it('stops at the end of the ride, and Play then starts again from 0:00', () => {
    player.seekVideoTime((ts[ts.length - 1] - ts[0]) / 1000 - 0.05);
    clockHand.frames(10);
    expect(route().paused).toBe(true);
    expect(route().position).toBe(ts.length - 1);
    expect(clockHand.pending()).toBe(0);
    player.togglePause();
    clockHand.frames(1);
    expect(clock().videoTime).toBeCloseTo(0.016, 9);
  });
});

describe('sync points', () => {
  beforeEach(() => load());

  it('adds a cut and jumps to it', () => {
    const ok = player.setSyncPoints(
      [...route().syncPoints, { videoTime: 120, rideTime: ts[0] + 3000 * 1000, rate: 2 }],
      120
    );
    expect(ok).toBe(true);
    expect(clock()).toEqual({ videoTime: 120, rideTime: ts[0] + 3000 * 1000 });
    player.seekVideoTime(130);
    expect(clock().rideTime).toBe(ts[0] + 3020 * 1000); // 2x after the cut
  });

  it('keeps the video time and moves the map when a point is nudged', () => {
    player.seekVideoTime(30);
    const nudged = route().syncPoints.map((p) => ({ ...p, rideTime: p.rideTime + 1000 }));
    player.setSyncPoints(nudged);
    expect(clock()).toEqual({ videoTime: 30, rideTime: ts[0] + 31000 });
  });

  it('rejects invalid points', () => {
    expect(player.setSyncPoints([{ videoTime: 0, rideTime: 1, rate: 0 }])).toBe(false);
    expect(player.setSyncPoints([])).toBe(false);
    expect(route().syncPoints).toHaveLength(1);
  });

  it('saves them and restores them when the same ride is loaded again', async () => {
    const points = [{ videoTime: 0, rideTime: ts[0] + 5000, rate: 3 }];
    player.setSyncPoints(points);
    await load();
    expect(route().syncPoints).toEqual(points);
  });
});

describe('step playback and the camera', () => {
  beforeEach(async () => {
    await load();
    player.toggleRealTime(false);
  });

  it('switching real-time off sets the normal zoom', () => {
    expect(route()).toMatchObject({ realTime: false, zoom: DEFAULT_ZOOM, pitch: DEFAULT_PITCH });
  });

  it('Reset zoom returns to the view the route started with', () => {
    player.setView({ pitch: 0, zoom: 12 });
    player.zoomBy(3);
    player.resetView();
    expect(route()).toMatchObject(defaultView(false));
    expect(map.lastMove()).toMatchObject({ kind: 'ease', ...defaultView(false) });
  });

  it('draws one point per frame with an eased camera', () => {
    player.stop();
    routeStore.update((s) => ({ ...s, position: 10 }));
    player.seek();
    expect(map.line()).toHaveLength(11);
    player.togglePause();
    clockHand.frames(5);
    expect(route().position).toBe(15);
    expect(map.line()).toHaveLength(16);
    expect(map.lastMove()).toMatchObject({ kind: 'ease', duration: 200 });
  });

  it('keeps position on the point on screen, as real-time mode does', () => {
    player.togglePause(); // pause
    player.togglePause(); // play in step mode
    clockHand.frames(3);
    const { position, coords, longLat } = route();
    expect(map.marker()).toEqual(coords[position]);
    expect(longLat).toEqual(coords[position]);
    expect(map.line()).toHaveLength(position + 1);
    // Pausing leaves the marker where it was
    player.stop();
    expect(map.marker()).toEqual(coords[position]);
  });

  it('stops at the last point', () => {
    player.stop();
    routeStore.update((s) => ({ ...s, position: ts.length - 3 }));
    player.togglePause();
    clockHand.frames(10);
    expect(route()).toMatchObject({ paused: true, position: ts.length - 1 });
    expect(map.line()).toHaveLength(ts.length);
  });

  it('starts again from the first point when Play is pressed at the end', () => {
    player.stop();
    routeStore.update((s) => ({ ...s, position: ts.length - 1 }));
    player.togglePause();
    expect(route().position).toBe(0);
    expect(map.line()).toHaveLength(1);
    clockHand.frames(2);
    expect(route().position).toBe(2);
  });

  it('zooms and changes view around the marker', () => {
    player.zoomBy(1);
    expect(route().zoom).toBe(DEFAULT_ZOOM + 1);
    player.setView({ pitch: 0, zoom: 12 });
    expect(map.lastMove()).toMatchObject({ kind: 'ease', zoom: 12, pitch: 0, center: map.marker() });
  });
});

describe('terrain elevation under the marker', () => {
  // A slope: 1 m higher for every 0.0001° north
  const slope = ([, lat]) => (lat - 54.5) * 10000 + 30;
  const terrain = () => get(terrainStore).elevation;

  it('reads the ground height at the start of a new ride', async () => {
    map.terrain = slope;
    await load();
    expect(terrain()).toBe(30);
  });

  it('follows the marker during real-time playback, between GPS points too', async () => {
    map.terrain = slope;
    await load();
    clockHand.frames(1, 2500); // 2.5 s in: halfway between points 2 and 3
    expect(terrain()).toBe(32.5);
  });

  it('is empty until the map’s terrain has loaded, then filled in when it settles', async () => {
    await load();
    expect(terrain()).toBeNull();
    map.terrain = slope; // tiles arrive
    player.refreshTerrain(); // what the map's 'idle' event calls
    expect(terrain()).toBe(30);
  });

  it('asks for real heights, not the exaggerated 3D ones', async () => {
    const query = vi.spyOn(map, 'queryTerrainElevation');
    await load();
    expect(query).toHaveBeenCalledWith(ride.coords[0], { exaggerated: false });
  });

  it('only updates the store when the height changes', async () => {
    map.terrain = () => 42;
    await load();
    const seen = [];
    const unsubscribe = terrainStore.subscribe((t) => seen.push(t.elevation));
    clockHand.frames(30);
    unsubscribe();
    expect(seen).toEqual([42]); // just the value at subscription
  });

  it('is empty with no map', () => {
    createPlayer(() => undefined).refreshTerrain();
    expect(terrain()).toBeNull();
  });
});

describe('skipping stops', () => {
  // Like the start of a Karoo ride: stood still for 108 s, then 82 s, then riding
  const stopRide = makeRide({ count: 60, stops: [{ after: 0, seconds: 107 }, { after: 2, seconds: 81 }] });

  beforeEach(() => load(stopRide.text));

  it('sits on the first point through a stop by default', () => {
    clockHand.frames(60, 1000);
    expect(route().position).toBe(0);
  });

  it('jumps straight to where riding starts again when switched on', () => {
    settingsStore.update((s) => ({ ...s, skipStops: true }));
    clockHand.frames(1, 16);
    expect(route().position).toBe(1);
    expect(clock().rideTime).toBe(stopRide.times[1]);
    clockHand.frames(1, 1000); // reaching point 2 is reaching the second stop: straight over it
    expect(route().position).toBe(3);
    clockHand.frames(5, 1000); // then normal riding, a point a second
    expect(route().position).toBe(8);
  });

  it('only jumps the stop, keeping video time and ride time in step', () => {
    settingsStore.update((s) => ({ ...s, skipStops: true }));
    clockHand.frames(1, 16);
    const [sync] = route().syncPoints;
    expect(clock().rideTime).toBe(sync.rideTime + clock().videoTime * 1000);
  });
});

describe('ride clock time zone', () => {
  beforeEach(() => load());

  it('defaults to the browser’s time zone', () => {
    expect(route().timeZone).toBe('Europe/London');
  });

  it('changes the time zone without moving the map or the sync points', () => {
    player.seekVideoTime(60);
    const before = { clock: clock(), points: route().syncPoints, marker: map.marker() };
    expect(player.setTimeZone('Europe/Paris')).toBe(true);
    expect(route().timeZone).toBe('Europe/Paris');
    expect(clock()).toEqual(before.clock);
    expect(route().syncPoints).toEqual(before.points);
    expect(map.marker()).toEqual(before.marker);
  });

  it('rejects an unknown time zone', () => {
    expect(player.setTimeZone('Mars/Olympus')).toBe(false);
    expect(route().timeZone).toBe('Europe/London');
  });

  it('is saved with the ride and restored when it is loaded again', async () => {
    player.setTimeZone('America/New_York');
    await load(makeRide({ count: 50, name: 'Other ride', start: ts[0] + 86400000 }).text);
    expect(route().timeZone).toBe('Europe/London'); // a different ride starts fresh
    await load();
    expect(route().timeZone).toBe('America/New_York');
  });
});

describe('with no route loaded', () => {
  it('ignores every action', () => {
    const noMap = createPlayer(() => undefined);
    expect(() => {
      noMap.togglePause();
      noMap.togglePause();
      noMap.restart();
      noMap.seek();
      noMap.zoomBy(1);
      noMap.toggleRealTime(true);
      noMap.seekVideoTime(5);
    }).not.toThrow();
    expect(noMap.setSyncPoints([{ videoTime: 0, rideTime: 0, rate: 1 }])).toBe(false);
    expect(noMap.setTimeZone('Europe/Paris')).toBe(true); // nothing to save, but harmless
    expect(localStorage.length).toBe(0);
    expect(route().paused).toBe(true);
    expect(route().pitch).toBe(DEFAULT_PITCH);
  });
});
