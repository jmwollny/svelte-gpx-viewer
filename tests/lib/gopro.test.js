import { describe, expect, it } from 'vitest';
import MP4Box from 'mp4box';
import {
  cameraClockToEpoch,
  extractGpmf,
  fileBaseName,
  gpmfToRoute,
  gpsSamplesToPoints,
  isGoproVideo,
  mergeGoproRoutes,
  noRouteMessage,
  readGoproRoute,
  readGoproSync,
} from '../../src/lib/gopro.js';
import { fileFromBytes, fixtureFile, readFixture } from '../helpers/files.js';
import { makeRide } from '../helpers/gpx.js';

// Where the video frames are in an MP4, as [start, end) byte ranges
const videoSampleRanges = (bytes) => {
  const mp4 = MP4Box.createFile();
  let info;
  mp4.onReady = (i) => (info = i);
  const buffer = bytes.slice().buffer;
  buffer.fileStart = 0;
  mp4.appendBuffer(buffer);
  mp4.flush();
  const video = info.tracks.find((t) => t.video);
  return mp4.getTrackById(video.id).samples.map((s) => [s.offset, s.offset + s.size]);
};

describe('isGoproVideo', () => {
  it('accepts GoPro videos and previews, in any case', () => {
    for (const name of ['GX010123.MP4', 'clip.mp4', 'GL010123.LRV', 'x.lrv']) expect(isGoproVideo(name)).toBe(true);
    for (const name of ['ride.gpx', 'mp4.gpx', 'video.mov', 'GX010123.THM']) expect(isGoproVideo(name)).toBe(false);
  });
});

describe('extractGpmf', () => {
  it('pulls out the telemetry and its timing', async () => {
    const { rawData, timing } = await extractGpmf(fixtureFile('gopro/hero8-no-fix.mp4'));
    expect(new TextDecoder().decode(rawData.slice(0, 4))).toBe('DEVC'); // a GPMF device block
    expect(timing.samples.map((s) => s.cts)).toEqual([0, 1001, 2002]); // one per second, in ms
    expect(timing.samples[0].duration).toBe(1001);
    expect(timing.videoDuration).toBeCloseTo(3.003, 3);
    expect(1 / timing.frameDuration).toBeCloseTo(29.97, 1);
    expect(timing.start.toISOString()).toBe('2019-11-18T15:41:25.000Z'); // the camera's clock
  });

  it('never reads the video frames, only the index and the telemetry', async () => {
    const bytes = readFixture('gopro/hero8-no-fix.mp4');
    const file = fileFromBytes('hero8.mp4', bytes);
    await extractGpmf(file);
    const frames = videoSampleRanges(bytes);
    const overlaps = file.reads.filter((r) => frames.some(([s, e]) => r.start < e && s < r.end));
    expect(overlaps).toEqual([]);
  });

  it('handles 64-bit box sizes, as used by large chapters', async () => {
    const original = readFixture('gopro/hero8-no-fix.mp4');
    // Append a box whose size is in the 64-bit field (after the index, so no offsets move)
    const extra = new Uint8Array(24);
    const view = new DataView(extra.buffer);
    view.setUint32(0, 1); // "size is in the next 8 bytes"
    extra.set([0x66, 0x72, 0x65, 0x65], 4); // 'free'
    view.setBigUint64(8, 24n);
    const bytes = new Uint8Array(original.length + extra.length);
    bytes.set(original);
    bytes.set(extra, original.length);
    const { timing } = await extractGpmf(fileFromBytes('big.mp4', bytes));
    expect(timing.samples).toHaveLength(3);
  });

  it('rejects files that are not MP4 videos', async () => {
    const gpx = fileFromBytes('ride.mp4', new TextEncoder().encode(makeRide({ count: 3 }).text));
    await expect(extractGpmf(gpx)).rejects.toThrow('not an MP4 video');
    await expect(extractGpmf(fileFromBytes('empty.mp4', new Uint8Array()))).rejects.toThrow('not an MP4 video');
  });

  it('rejects videos without GoPro telemetry', async () => {
    await expect(extractGpmf(fixtureFile('gopro/no-telemetry.mp4'))).rejects.toThrow('no GoPro telemetry');
  });

  it('rejects a damaged box size instead of looping', async () => {
    const bytes = readFixture('gopro/hero8-no-fix.mp4').slice(0, 64);
    new DataView(bytes.buffer).setUint32(0, 4); // ftyp claims to be 4 bytes long
    await expect(extractGpmf(fileFromBytes('bad.mp4', bytes))).rejects.toThrow('damaged');
  });
});

describe('gpmfToRoute', () => {
  it('turns a locked GPS track into a route like parseGpx returns', async () => {
    const route = await gpmfToRoute({ rawData: readFixture('gopro/hero7-fix.raw') }, 'Vigo');
    expect(route).toMatchObject({ name: 'Vigo', hasTimes: true, droppedPoints: 0, device: 'Hero7 Black' });
    expect(route.points.length).toBeGreaterThan(50);
    const [first] = route.points;
    expect(first.lat).toBeCloseTo(42.3426, 3);
    expect(first.lon).toBeCloseTo(-8.7526, 3);
    for (const p of route.points) {
      expect(Object.keys(p).sort()).toEqual(['ele', 'lat', 'lon', 'speed', 'time', 'videoTime']);
      expect(Number.isFinite(p.speed)).toBe(true);
    }
    // UTC times from the GPS, increasing, about 200 ms apart
    const steps = route.points.slice(1).map((p, i) => p.time - route.points[i].time);
    expect(Math.min(...steps)).toBeGreaterThan(0);
    expect(steps.reduce((a, b) => a + b) / steps.length).toBeCloseTo(200, -1);
    expect(new Date(first.time).toISOString()).toMatch(/^2019-01-03T16:33/);
  });

  it('refuses a clip whose GPS never got a fix', async () => {
    await expect(readGoproRoute(fixtureFile('gopro/hero8-no-fix.mp4'))).rejects.toThrow(
      /the GPS never got a fix \(0 of \d+ readings\)/
    );
  });

});

describe('fileBaseName', () => {
  it('drops the extension for the route name', () => {
    expect(fileBaseName('GX010042.MP4')).toBe('GX010042');
    expect(fileBaseName('my.ride.lrv')).toBe('my.ride');
    expect(fileBaseName('noext')).toBe('noext');
  });
});

describe('gpsSamplesToPoints', () => {
  const at = (cts, value, extra = {}) => ({
    cts,
    date: new Date(Date.UTC(2024, 6, 20, 10) + cts),
    value,
    ...extra,
  });
  const good = { fix: 3, precision: 120 };

  it('drops samples without a fix, with poor precision, or at 0,0', () => {
    const samples = [
      at(0, [51.5, -0.1, 30, 5, 5], { fix: 0, precision: 9999 }),
      at(300, [51.5, -0.1, 30, 5, 5], { fix: 3, precision: 900 }),
      at(600, [0, 0, 0, 0, 0], good),
      at(900, [51.5, -0.1, 30, 5, 5], good),
      at(1200, [51.5001, -0.1, 31, 5, 5], good),
    ];
    const { points, dropped } = gpsSamplesToPoints(samples, 'GPS5');
    expect(dropped).toBe(3);
    expect(points.map((p) => p.videoTime)).toEqual([0.9, 1.2]);
  });

  it('reads fix and precision from GPS9 samples (HERO11 and later)', () => {
    const samples = [
      at(0, [51.5, -0.1, 30, 5, 5, 0, 0, 9.99, 0]), // no fix
      at(300, [51.5, -0.1, 30, 5, 5, 0, 0, 1.5, 3]),
      at(600, [51.5, -0.1, 30, 5, 5, 0, 0, 6, 3]), // DOP 6: too imprecise
    ];
    const { points, dropped } = gpsSamplesToPoints(samples, 'GPS9');
    expect(dropped).toBe(2);
    expect(points).toHaveLength(1);
  });

  it('averages samples into time steps', () => {
    const samples = [
      at(0, [51.0, -0.2, 10, 4, 4], good),
      at(55, [51.2, -0.4, 20, 6, 6], good),
      at(110, [51.4, -0.6, 30, 8, 8], good),
      at(220, [52.0, -1.0, 40, 10, 10], good),
    ];
    const { points } = gpsSamplesToPoints(samples, 'GPS5', { interval: 200 });
    expect(points).toHaveLength(2);
    expect(points[0].lat).toBeCloseTo(51.2, 9);
    expect(points[0].lon).toBeCloseTo(-0.4, 9);
    expect(points[0]).toMatchObject({ ele: 20, speed: 6, videoTime: 0.055 });
    expect(points[0].time).toBe(Date.UTC(2024, 6, 20, 10) + 55);
    expect(points[1]).toMatchObject({ lat: 52, lon: -1, speed: 10 });
  });

  it('keeps times strictly increasing', () => {
    const samples = [at(0, [51, 0, 0, 1, 1], good), at(300, [51, 0, 0, 1, 1], good)];
    samples[1].date = samples[0].date; // GPS time stalled
    expect(gpsSamplesToPoints(samples, 'GPS5').points).toHaveLength(1);
  });
});

describe('cameraClockToEpoch', () => {
  // GoPro stores the camera's local time labelled as UTC
  const camera = new Date('2019-11-18T15:41:25.500Z');

  it('reads the camera time in the given time zone', () => {
    expect(cameraClockToEpoch(camera, 'America/Los_Angeles')).toBe(Date.parse('2019-11-18T23:41:25.500Z'));
    expect(cameraClockToEpoch(camera, 'Europe/London')).toBe(Date.parse('2019-11-18T15:41:25.500Z'));
    expect(cameraClockToEpoch(new Date('2024-07-20T11:00:00Z'), 'Europe/London')).toBe(Date.parse('2024-07-20T10:00:00Z')); // BST
  });
});

describe('readGoproSync', () => {
  it('falls back to the camera clock when the GPS never got a fix', async () => {
    const sync = await readGoproSync(fixtureFile('gopro/hero8-no-fix.mp4'), { timeZone: 'America/Los_Angeles' });
    expect(sync.method).toBe('camera-clock');
    expect(sync.duration).toBeCloseTo(3.003, 3);
    // 43 s before the GPS time the camera logged for this clip (23:42:08Z): the camera clock is a rough guide
    expect(sync.rideStart).toBe(Date.parse('2019-11-18T23:41:25Z'));
  });

  it('still rejects a video with no GoPro telemetry', async () => {
    await expect(readGoproSync(fixtureFile('gopro/no-telemetry.mp4'), { timeZone: 'UTC' })).rejects.toThrow('no GoPro telemetry');
  });
});

describe('mergeGoproRoutes', () => {
  const r = (name, times, dropped = 0) => ({
    name,
    device: 'HERO9 Black',
    droppedPoints: dropped,
    points: times.map((time, i) => ({ lon: i, lat: 0, ele: 0, speed: 1, time, videoTime: i })),
  });

  it('joins chapters in time order, named after the first', () => {
    const merged = mergeGoproRoutes([r('GX020001', [5000, 6000]), r('GX010001', [1000, 2000], 3)]);
    expect(merged.name).toBe('GX010001 + 1 more');
    expect(merged.points.map((p) => p.time)).toEqual([1000, 2000, 5000, 6000]);
    expect(merged).toMatchObject({ hasTimes: true, device: 'HERO9 Black', droppedPoints: 3 });
  });

  it('drops overlapping points so time keeps going forward', () => {
    const merged = mergeGoproRoutes([r('A', [1000, 2000, 3000]), r('B', [3000, 4000])]);
    expect(merged.points.map((p) => p.time)).toEqual([1000, 2000, 3000, 4000]);
    expect(merged.droppedPoints).toBe(1);
  });

  it('keeps a single route’s name', () => {
    expect(mergeGoproRoutes([r('GX010001', [1, 2])]).name).toBe('GX010001');
  });
});

describe('noRouteMessage', () => {
  const s = (fix, precision) => ({ value: [51, 0, 0, 0, 0], fix, precision });

  it('says when the GPS never got a fix, counting the readings, and how to fix it', () => {
    const samples = Array.from({ length: 231 }, () => s(0, 9999));
    expect(noRouteMessage(samples, 'GPS5', 231)).toBe(
      "the GPS never got a fix (0 of 231 readings), so there's no route. " +
        'Record outdoors with GPS switched on, and give it time to lock'
    );
  });

  it('says when readings had a fix but were too imprecise', () => {
    const samples = [s(3, 120), ...Array.from({ length: 39 }, () => s(3, 900)), ...Array.from({ length: 60 }, () => s(0, 9999))];
    expect(noRouteMessage(samples, 'GPS5', 99)).toBe(
      "only 1 of 100 GPS readings were usable (40 had a fix, but the rest were too imprecise), so there's no route"
    );
  });

  it('reads the fix from GPS9 samples (HERO11 and later)', () => {
    const samples = [{ value: [51, 0, 0, 0, 0, 0, 0, 9.99, 0] }];
    expect(noRouteMessage(samples, 'GPS9', 1)).toMatch(/never got a fix \(0 of 1 readings\)/);
  });
});
