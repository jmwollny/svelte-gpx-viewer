// Adding a GoPro clip to a ride loaded from GPX (e.g. a Karoo ride).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import { createPlayer } from '../../src/lib/player.js';
import { routeStore } from '../../src/stores/routeStore.js';
import { clockStore } from '../../src/stores/clockStore.js';
import { readGoproSync } from '../../src/lib/gopro.js';
import { createFakeMap, createFakeVideo, installFrameClock } from '../helpers/browser.js';
import { RIDE_START as R0, gpxFile, makeRide } from '../helpers/gpx.js';

vi.mock('../../src/lib/gopro.js', async (importOriginal) => ({
  ...(await importOriginal()),
  readGoproSync: vi.fn(),
}));

const route = () => get(routeStore);
const clock = () => get(clockStore);
const clip = (name = 'GX010001.MP4') => ({ name, size: 1 });

// A 10-minute ride at 1 Hz; the clip starts 2 minutes in and runs 3 minutes
const karoo = makeRide({ count: 600 });
const CLIP_START = R0 + 120000;
const gpsSync = { method: 'gps', rideStart: CLIP_START, duration: 180 };

let map;
let player;

beforeEach(async () => {
  readGoproSync.mockReset();
  readGoproSync.mockResolvedValue(gpsSync);
  URL.createObjectURL = vi.fn((file) => `blob:${file.name}`);
  URL.revokeObjectURL = vi.fn();
  map = createFakeMap();
  installFrameClock();
  player = createPlayer(() => map);
  await player.loadFile(gpxFile('karoo.gpx', karoo.text));
});

afterEach(() => {
  delete URL.createObjectURL;
  delete URL.revokeObjectURL;
});

describe('adding a GoPro clip to a Karoo ride', () => {
  it('keeps the Karoo ride as the route and places the clip by its GPS time', async () => {
    expect(await player.attachVideo(clip())).toEqual(['gps']);
    const s = route();
    expect(s.coords).toEqual(karoo.coords);
    expect(s.videos).toEqual([
      { url: 'blob:GX010001.MP4', name: 'GX010001.MP4', syncedBy: 'gps', duration: 180, rideStart: CLIP_START, offset: 0 },
    ]);
    expect(s.syncPoints).toEqual([{ videoTime: 0, rideTime: CLIP_START, rate: 1 }]);
    expect(s.realTime).toBe(true);
    expect(s.paused).toBe(true);
    // Video 0:00 shows the Karoo ride 2 minutes in
    expect(clock()).toEqual({ videoTime: 0, rideTime: CLIP_START });
    expect(s.position).toBe(120);
  });

  it('reads the camera clock in the ride’s time zone', async () => {
    routeStore.update((s) => ({ ...s, timeZone: 'Europe/Paris' }));
    await player.attachVideo(clip());
    expect(readGoproSync).toHaveBeenCalledWith(expect.objectContaining({ name: 'GX010001.MP4' }), { timeZone: 'Europe/Paris' });
  });

  it('says when it fell back to the camera clock', async () => {
    readGoproSync.mockResolvedValue({ ...gpsSync, method: 'camera-clock' });
    expect(await player.attachVideo(clip())).toEqual(['camera-clock']);
    expect(route().videos[0].syncedBy).toBe('camera-clock');
  });

  it('lets the clip drive the map along the Karoo track', async () => {
    await player.attachVideo(clip());
    const video = createFakeVideo({ duration: 180 });
    player.setVideoElement(video);
    video.currentTime = 30;
    expect(route().position).toBe(150);
  });

  it('refuses a clip recorded outside the ride, showing both times', async () => {
    readGoproSync.mockResolvedValue({ ...gpsSync, rideStart: R0 + 86400000 });
    await expect(player.attachVideo(clip())).rejects.toThrow(/recorded 11:00:00–11:03:00, outside this ride \(11:00:00–11:09:59\)/);
    expect(route().videos).toEqual([]);
  });

  it('accepts a clip that only overlaps the start or end of the ride', async () => {
    readGoproSync.mockResolvedValue({ ...gpsSync, rideStart: R0 - 60000 });
    await expect(player.attachVideo(clip())).resolves.toEqual(['gps']);
  });

  it('replaces an earlier clip', async () => {
    await player.attachVideo(clip('GX010001.MP4'));
    await player.attachVideo(clip('GX020001.MP4'));
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:GX010001.MP4');
    expect(route().videos.map((v) => v.name)).toEqual(['GX020001.MP4']);
  });

  it('is cleared by loading another ride', async () => {
    await player.attachVideo(clip());
    await player.loadFile(gpxFile('next.gpx', makeRide({ count: 20 }).text));
    expect(route().videos).toEqual([]);
  });

  it('needs a ride with timestamps first', async () => {
    await player.loadFile(gpxFile('plain.gpx', '<gpx><trk><trkseg><trkpt lat="1" lon="1"/><trkpt lat="2" lon="2"/></trkseg></trk></gpx>'));
    await expect(player.attachVideo(clip())).rejects.toThrow('load a ride with timestamps first');
    expect(readGoproSync).not.toHaveBeenCalled();
  });
});
