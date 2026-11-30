// Reads the GPS track that GoPro cameras (HERO5 and later) record inside their
// videos, and turns it into a route like parseGpx() returns.
//
// A GoPro MP4 holds a telemetry track (codec "gpmd", handler "GoPro MET") in
// GoPro's GPMF format, next to the video and audio. GoPro writes the MP4's
// index (the "moov" box) at the end of the file, after gigabytes of video. So
// rather than stream the whole file, this reads only:
//   1. the top-level box headers, to find the index;
//   2. the index, to find where each telemetry sample is;
//   3. those samples (a few KB per second of video).
// That is a few MB out of a 4 GB chapter. The GPMF is then decoded by
// gopro-telemetry.

import MP4Box from 'mp4box';
import goproTelemetry from 'gopro-telemetry';
import { syncPointsFromVideo } from './sync.js';
import { zonedTimeToEpoch } from './timezone.js';

/** True for file names the GoPro reader handles: .MP4 videos and .LRV previews. */
export const isGoproVideo = (name) => /\.(mp4|lrv)$/i.test(name);

/** A file name without its extension, e.g. "GX010123" for "GX010123.MP4". */
export const fileBaseName = (name) => name.replace(/\.[^.]+$/, '');

/** A file that can be read in pieces: a browser File/Blob, or anything with size and slice(). */
const readRange = async (file, start, end) =>
  new Uint8Array(await file.slice(start, end).arrayBuffer());

const boxType = (bytes) => String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]);

// Top-level boxes as { type, start, size, headerSize }, from their headers only
const topLevelBoxes = async (file) => {
  const boxes = [];
  let offset = 0;
  while (offset + 8 <= file.size) {
    const header = await readRange(file, offset, offset + 8);
    let size = new DataView(header.buffer).getUint32(0);
    let headerSize = 8;
    if (size === 1) {
      // 64-bit size in the next 8 bytes, used for large mdat boxes
      if (offset + 16 > file.size) break;
      const large = await readRange(file, offset + 8, offset + 16);
      size = Number(new DataView(large.buffer).getBigUint64(0));
      headerSize = 16;
    } else if (size === 0) {
      size = file.size - offset; // runs to the end of the file
    }
    if (size < headerSize) throw new Error('the video file is damaged');
    boxes.push({ type: boxType(header), start: offset, size, headerSize });
    offset += size;
  }
  return boxes;
};

const toMp4BoxBuffer = (bytes, fileStart) => {
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  buffer.fileStart = fileStart;
  return buffer;
};

/**
 * Pulls the raw GPMF telemetry and its timing out of a GoPro video, reading
 * only the parts of the file it needs.
 * @param {{ size: number, slice: (start: number, end: number) => { arrayBuffer: () => Promise<ArrayBuffer> } }} file
 * @returns {Promise<{ rawData: Uint8Array, timing: { videoDuration: number, frameDuration: number, start: Date, samples: { cts: number, duration: number }[] } }>}
 *   `timing` is what gopro-telemetry expects: sample times in ms from the start of the video.
 */
export const extractGpmf = async (file) => {
  const boxes = await topLevelBoxes(file);
  if (!boxes.some((b) => b.type === 'ftyp') || !boxes.some((b) => b.type === 'moov')) {
    throw new Error('this is not an MP4 video');
  }

  // Feed mp4box every box: small ones whole, big media data boxes as just
  // their header, so it knows to skip them.
  const mp4 = MP4Box.createFile();
  let info = null;
  let parseError = null;
  mp4.onReady = (i) => (info = i);
  mp4.onError = (e) => (parseError = e);
  for (const box of boxes) {
    const whole = box.type !== 'mdat';
    const end = whole ? box.start + box.size : box.start + box.headerSize;
    mp4.appendBuffer(toMp4BoxBuffer(await readRange(file, box.start, end), box.start));
  }
  mp4.flush();
  if (!info) throw new Error(`could not read the video file${parseError ? `: ${parseError}` : ''}`);

  const track = info.tracks.find((t) => t.codec === 'gpmd');
  if (!track) throw new Error('this video has no GoPro telemetry');
  const samples = mp4.getTrackById(track.id).samples;

  // Read the telemetry samples themselves
  const parts = await Promise.all(samples.map((s) => readRange(file, s.offset, s.offset + s.size)));
  const rawData = new Uint8Array(parts.reduce((total, p) => total + p.length, 0));
  let position = 0;
  for (const part of parts) {
    rawData.set(part, position);
    position += part.length;
  }

  const video = info.tracks.find((t) => t.video) ?? info.tracks.find((t) => t.type === 'video');
  const videoDuration = video
    ? video.movie_duration / video.movie_timescale
    : info.duration / info.timescale;
  return {
    rawData,
    timing: {
      videoDuration,
      frameDuration: video ? videoDuration / video.nb_samples : 1 / 30,
      // The camera's clock, which GoPro stores as local time labelled UTC.
      // Null when the file has none (MP4's "no date" is 1904-01-01).
      start: info.created && info.created.getUTCFullYear() > 1904 ? info.created : null,
      samples: samples.map((s) => ({
        cts: (s.cts * 1000) / s.timescale,
        duration: (s.duration * 1000) / s.timescale,
      })),
    },
  };
};

// Fix quality and precision for a GPS sample. GPS5 (up to HERO10) carries
// them as "sticky" values; GPS9 (HERO11+) carries them in the sample itself.
const fixOf = (sample, key) => (key === 'GPS9' ? sample.value[8] : sample.fix);
const precisionOf = (sample, key) => (key === 'GPS9' ? sample.value[7] * 100 : sample.precision);

/**
 * Turns gopro-telemetry GPS samples into route points, dropping samples
 * without a usable fix (before the GPS locks the camera records junk) and
 * averaging the 10-18 Hz samples into `interval` ms steps to smooth jitter.
 * @param {{ value: number[], cts: number, date: Date | string, fix?: number, precision?: number }[]} samples
 * @param {'GPS5' | 'GPS9'} key which stream they came from
 * @param {{ minFix?: number, maxPrecision?: number, interval?: number }} [options]
 *   `minFix`: 2 = 2D lock, 3 = 3D lock. `maxPrecision`: dilution of precision x100 (under 500 is good).
 * @returns {{ points: { lon: number, lat: number, ele: number, time: number, speed: number, videoTime: number }[], dropped: number }}
 *   `time` is UTC epoch ms from the GPS; `videoTime` is seconds from the start of the video.
 */
export const gpsSamplesToPoints = (samples, key, { minFix = 2, maxPrecision = 500, interval = 200 } = {}) => {
  const usable = samples.filter((s) => {
    const fix = fixOf(s, key);
    const precision = precisionOf(s, key);
    return (
      fix >= minFix &&
      (precision === undefined || precision < maxPrecision) &&
      Number.isFinite(s.value[0]) &&
      Number.isFinite(s.value[1]) &&
      !(s.value[0] === 0 && s.value[1] === 0)
    );
  });

  // Average into time buckets
  const buckets = new Map();
  for (const s of usable) {
    const bucket = Math.floor(s.cts / interval);
    if (!buckets.has(bucket)) buckets.set(bucket, []);
    buckets.get(bucket).push(s);
  }
  const mean = (list, f) => list.reduce((total, s) => total + f(s), 0) / list.length;
  const points = [];
  let lastTime = -Infinity;
  for (const group of buckets.values()) {
    const time = Math.round(mean(group, (s) => new Date(s.date).getTime()));
    if (!Number.isFinite(time) || time <= lastTime) continue; // keep times increasing
    lastTime = time;
    points.push({
      lat: mean(group, (s) => s.value[0]),
      lon: mean(group, (s) => s.value[1]),
      ele: mean(group, (s) => s.value[2]),
      speed: mean(group, (s) => s.value[3]), // 2D ground speed, m/s
      time,
      videoTime: mean(group, (s) => s.cts) / 1000,
    });
  }
  return { points, dropped: samples.length - usable.length };
};

/**
 * Why a clip's GPS gave no route, counting the readings, for the user.
 * @param {object[]} samples the GPS samples from gopro-telemetry
 * @param {'GPS5' | 'GPS9'} key
 * @param {number} dropped how many gpsSamplesToPoints dropped
 * @param {{ minFix?: number }} [options]
 */
export const noRouteMessage = (samples, key, dropped, { minFix = 2 } = {}) => {
  const total = samples.length;
  const withFix = samples.filter((s) => fixOf(s, key) >= minFix).length;
  if (withFix === 0) {
    return (
      `the GPS never got a fix (0 of ${total} readings), so there's no route. ` +
      'Record outdoors with GPS switched on, and give it time to lock'
    );
  }
  const usable = total - dropped;
  return (
    `only ${usable} of ${total} GPS readings were usable (${withFix} had a fix, but the rest ` +
    "were too imprecise), so there's no route"
  );
};

/**
 * Decodes GPMF telemetry into a route.
 * @param {{ rawData: Uint8Array, timing?: object }} gpmf from extractGpmf()
 * @param {string} name for the route
 * @param {object} [options] see gpsSamplesToPoints
 */
export const gpmfToRoute = async (gpmf, name, options) => {
  const telemetry = await goproTelemetry(gpmf, {
    stream: ['GPS'], // GPS5 or GPS9, whichever the camera has
    repeatSticky: true, // put fix and precision on every GPS5 sample
    ellipsoid: true, // leave altitude as recorded (HERO8+ record sea level already)
  });
  const device = Object.values(telemetry).find((d) => d.streams?.GPS5 || d.streams?.GPS9);
  if (!device) throw new Error('this camera did not record GPS');
  const key = device.streams.GPS9 ? 'GPS9' : 'GPS5';
  const samples = device.streams[key].samples;
  const { points, dropped } = gpsSamplesToPoints(samples, key, options);
  if (points.length < 2) {
    throw new Error(noRouteMessage(samples, key, dropped, options));
  }
  return {
    name,
    points,
    hasTimes: true,
    droppedPoints: dropped,
    device: device['device name'] ?? null,
    // Camera clock at the start of the video (local time stored as UTC, often wrong)
    cameraStart: gpmf.timing?.start ?? null,
  };
};

/**
 * The camera's clock as epoch ms. GoPro stores its local wall-clock time
 * labelled as UTC, so the "UTC" fields are read as a time in `timeZone`.
 * @param {Date} cameraStart from the MP4 (timing.start)
 * @param {string} timeZone where the camera's clock was set, e.g. the ride's time zone
 */
export const cameraClockToEpoch = (cameraStart, timeZone) =>
  zonedTimeToEpoch(
    {
      year: cameraStart.getUTCFullYear(),
      month: cameraStart.getUTCMonth() + 1,
      day: cameraStart.getUTCDate(),
      hour: cameraStart.getUTCHours(),
      minute: cameraStart.getUTCMinutes(),
    },
    cameraStart.getUTCSeconds() * 1000 + cameraStart.getUTCMilliseconds(),
    timeZone
  );

/**
 * Works out where a GoPro clip sits in time, to sync it to a ride recorded
 * by another device (such as a Karoo).
 * - 'gps': from the GPS times the camera recorded, which are exact.
 * - 'camera-clock': if the GPS never got a fix, from the camera's own clock,
 *   read in `timeZone`. Often off by seconds or more, so worth checking.
 * @param {File} file
 * @param {{ timeZone: string }} options
 * @returns {Promise<{ method: 'gps' | 'camera-clock', rideStart: number, duration: number }>}
 *   `rideStart` is the epoch ms of the clip's first frame; `duration` is its length in seconds.
 */
export const readGoproSync = async (file, { timeZone }) => {
  const gpmf = await extractGpmf(file);
  const duration = gpmf.timing.videoDuration;
  try {
    const route = await gpmfToRoute(gpmf, fileBaseName(file.name));
    return { method: 'gps', rideStart: syncPointsFromVideo(route.points)[0].rideTime, duration };
  } catch (gpsError) {
    if (!gpmf.timing.start) throw gpsError;
    const rideStart = cameraClockToEpoch(gpmf.timing.start, timeZone);
    return { method: 'camera-clock', rideStart, duration };
  }
};

/**
 * Reads the GPS route from a GoPro video (.MP4, or an .LRV preview).
 * Throws an Error with a message for the user if there is no usable GPS.
 * @param {File} file
 * @param {object} [options] see gpsSamplesToPoints
 */
export const readGoproRoute = async (file, options) => {
  const gpmf = await extractGpmf(file);
  const route = await gpmfToRoute(gpmf, fileBaseName(file.name), options);
  return { ...route, videoDuration: gpmf.timing.videoDuration };
};

/**
 * Joins the routes of several clips (such as the chapters of one recording)
 * into one, in time order. Points that would make time go backwards (an
 * overlap between clips) are dropped.
 * @param {object[]} routes from readGoproRoute
 */
export const mergeGoproRoutes = (routes) => {
  const points = routes.flatMap((r) => r.points).sort((a, b) => a.time - b.time);
  const merged = [];
  for (const p of points) {
    if (!merged.length || p.time > merged[merged.length - 1].time) merged.push(p);
  }
  const first = [...routes].sort((a, b) => a.points[0].time - b.points[0].time)[0];
  return {
    name: routes.length > 1 ? `${first.name} + ${routes.length - 1} more` : first.name,
    points: merged,
    hasTimes: true,
    droppedPoints: routes.reduce((n, r) => n + r.droppedPoints, 0) + points.length - merged.length,
    device: first.device,
  };
};
