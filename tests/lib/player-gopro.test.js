// Loading a GoPro video as the route.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import { createPlayer } from '../../src/lib/player.js';
import { routeStore } from '../../src/stores/routeStore.js';
import { settingsStore } from '../../src/stores/settingsStore.js';
import { fileBaseName, gpmfToRoute, readGoproRoute } from '../../src/lib/gopro.js';
import { createFakeMap, installFrameClock } from '../helpers/browser.js';
import { syncPointsFromVideo } from '../../src/lib/sync.js';
import { fixtureFile, readFixture } from '../helpers/files.js';
import { gpxFile, makeRide } from '../helpers/gpx.js';

// The video fixtures have no GPS fix, so for a successful load the reader is
// given the real, locked HERO7 telemetry instead of the video's own.
vi.mock('../../src/lib/gopro.js', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, readGoproRoute: vi.fn(actual.readGoproRoute) };
});
const useLockedTelemetry = () =>
  readGoproRoute.mockImplementationOnce((file) =>
    gpmfToRoute({ rawData: readFixture('gopro/hero7-fix.raw') }, fileBaseName(file.name))
  );

const route = () => get(routeStore);

let map;
let player;

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  readGoproRoute.mockClear();
  map = createFakeMap();
  installFrameClock();
  player = createPlayer(() => map);
});

describe('loading a GoPro video', () => {
  it('uses the GPS the camera recorded as the route', async () => {
    useLockedTelemetry();
    await player.loadFile(fixtureFile('gopro/hero8-no-fix.mp4', 'GX010001.MP4'));
    const s = route();
    expect(readGoproRoute).toHaveBeenCalledOnce();
    expect(s).toMatchObject({ name: 'GX010001', loadId: 1, realTime: true, paused: false });
    expect(s.coords.length).toBeGreaterThan(50);
    expect(s.coords[0][1]).toBeCloseTo(42.3426, 3); // lat
    expect(s.timestamps).toHaveLength(s.coords.length);
    expect(map.line()).toEqual([s.coords[0]]);
  });

  it('syncs the route to its own video from the GPS times, not the ride start', async () => {
    useLockedTelemetry();
    await player.loadFile(fixtureFile('gopro/hero8-no-fix.mp4', 'GX010001.MP4'));
    const expected = await gpmfToRoute({ rawData: readFixture('gopro/hero7-fix.raw') }, 'x');
    expect(route().syncPoints).toEqual(syncPointsFromVideo(expected.points));
  });

  it('takes speed straight from the camera’s GPS', async () => {
    useLockedTelemetry();
    await player.loadFile(fixtureFile('gopro/hero8-no-fix.mp4', 'GX010001.MP4'));
    const expected = await gpmfToRoute({ rawData: readFixture('gopro/hero7-fix.raw') }, 'x');
    expect(route().speeds).toEqual(expected.points.map((p) => p.speed));
    expect(route().elevations).toEqual(expected.points.map((p) => p.ele));
  });

  it('reads .LRV previews too', async () => {
    useLockedTelemetry();
    await player.loadFile(fixtureFile('gopro/hero8-no-fix.mp4', 'GL010001.LRV'));
    expect(readGoproRoute).toHaveBeenCalledOnce();
    expect(route().name).toBe('GL010001');
  });

  it('explains a video whose GPS never got a fix, leaving the current route alone', async () => {
    await player.loadFile(gpxFile('ride.gpx', makeRide({ count: 10 }).text));
    const before = route();
    await expect(player.loadFile(fixtureFile('gopro/hero8-no-fix.mp4', 'GX010002.MP4'))).rejects.toThrow(
      /the GPS never got a fix \(0 of \d+ readings\)/
    );
    expect(route()).toBe(before);
  });

  it('explains a video with no GoPro telemetry', async () => {
    await expect(player.loadFile(fixtureFile('gopro/no-telemetry.mp4', 'holiday.mp4'))).rejects.toThrow(
      'no GoPro telemetry'
    );
  });

  it('does not change the elevation choice for a GPX file', async () => {
    settingsStore.update((s) => ({ ...s, elevationSource: 'file' }));
    await player.loadFile(gpxFile('ride.gpx', makeRide({ count: 10 }).text));
    expect(get(settingsStore).elevationSource).toBe('file');
  });

  it('leaves the elevation choice alone when a video cannot be loaded', async () => {
    settingsStore.update((s) => ({ ...s, elevationSource: 'file' }));
    await expect(player.loadFile(fixtureFile('gopro/hero8-no-fix.mp4', 'GX010002.MP4'))).rejects.toThrow();
    expect(get(settingsStore).elevationSource).toBe('file');
  });

  it('still reads GPX files as GPX', async () => {
    await player.loadFile(gpxFile('ride.gpx', makeRide({ count: 10 }).text));
    expect(readGoproRoute).not.toHaveBeenCalled();
    expect(route().coords).toHaveLength(10);
  });
});
