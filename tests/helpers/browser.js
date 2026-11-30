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
