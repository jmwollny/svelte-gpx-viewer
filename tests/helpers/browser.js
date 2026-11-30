// Stand-ins for the browser and Mapbox, for driving the player in tests.
import { vi } from 'vitest';

/** A fake Mapbox map that records what was drawn and where the camera went. */
export const createFakeMap = () => {
  const sources = {};
  const moves = [];
  return {
    sources,
    moves,
    getSource: (id) => ({ setData: (data) => (sources[id] = structuredClone(data)) }),
    panTo: (center, options) => moves.push({ kind: 'ease', center, ...options }),
    jumpTo: (options) => moves.push({ kind: 'jump', ...options }),
    resize: vi.fn(),
    // Ground height from the elevation model; null where tiles haven't loaded.
    // Tests set `terrain` to a function of [lon, lat].
    terrain: () => null,
    queryTerrainElevation(lngLat, options) {
      return options?.exaggerated === false ? this.terrain(lngLat) : null;
    },
    /** Coordinates of the line drawn so far */
    line: () => sources.route_in_progress?.geometry.coordinates ?? [],
    /** Marker position */
    marker: () => sources.point?.coordinates ?? null,
    lastMove: () => moves[moves.length - 1],
  };
};

/**
 * A stand-in for a <video> element: play(), pause() and the currentTime
 * setter fire the same events a real one does ('play', 'pause', 'seeked').
 * `advance(seconds)` moves the playhead as playback would (no event), and
 * `end()` fires 'ended'.
 */
export const createFakeVideo = ({ duration = 600, deferLoad = false } = {}) => {
  const video = new EventTarget();
  let time = 0;
  Object.assign(video, {
    paused: true,
    duration,
    play: vi.fn(() => {
      if (video.paused) {
        video.paused = false;
        video.dispatchEvent(new Event('play'));
      }
      return Promise.resolve();
    }),
    pause: vi.fn(() => {
      if (!video.paused) {
        video.paused = true;
        video.dispatchEvent(new Event('pause'));
      }
    }),
    advance(seconds) {
      time += seconds;
    },
    end() {
      video.paused = true;
      video.dispatchEvent(new Event('ended'));
    },
  });
  Object.defineProperty(video, 'currentTime', {
    get: () => time,
    set: (value) => {
      time = value;
      video.dispatchEvent(new Event('seeked'));
    },
  });
  // Loading a new source pauses playback and rewinds, then reports its
  // metadata. With `{ deferLoad: true }` the test fires 'loadedmetadata'
  // itself via `finishLoading()`, as a real video loads asynchronously.
  let src = '';
  video.sources = [];
  Object.defineProperty(video, 'src', {
    get: () => src,
    set: (value) => {
      src = value;
      video.sources.push(value);
      time = 0;
      if (!video.paused) {
        video.paused = true;
        video.dispatchEvent(new Event('pause'));
      }
      if (!deferLoad) video.dispatchEvent(new Event('loadedmetadata'));
    },
  });
  video.finishLoading = () => video.dispatchEvent(new Event('loadedmetadata'));
  return video;
};

/**
 * Replaces requestAnimationFrame and performance.now with a clock the test
 * advances by hand, so playback is deterministic.
 */
export const installFrameClock = () => {
  let now = 1000;
  let queue = [];
  let nextId = 1;
  vi.stubGlobal('requestAnimationFrame', (cb) => {
    const id = nextId++;
    queue.push({ id, cb });
    return id;
  });
  vi.stubGlobal('cancelAnimationFrame', (id) => {
    queue = queue.filter((q) => q.id !== id);
  });
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  return {
    /** Runs `count` animation frames, `ms` apart */
    frames(count = 1, ms = 16) {
      for (let i = 0; i < count; i++) {
        now += ms;
        const due = queue;
        queue = [];
        due.forEach(({ cb }) => cb(now));
      }
    },
    /** Number of frame callbacks waiting to run */
    pending: () => queue.length,
  };
};
