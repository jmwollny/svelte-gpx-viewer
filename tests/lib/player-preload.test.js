// With two <video> elements, the next chapter preloads in the hidden one and
// the two swap when a chapter ends, so playback carries straight on.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import { createPlayer } from '../../src/lib/player.js';
import { routeStore } from '../../src/stores/routeStore.js';
import { clockStore } from '../../src/stores/clockStore.js';
import { readGoproRoute } from '../../src/lib/gopro.js';
import { createFakeMap, createFakeVideo, installFrameClock } from '../helpers/browser.js';
import { RIDE_START as R0 } from '../helpers/gpx.js';

vi.mock('../../src/lib/gopro.js', async (importOriginal) => ({
  ...(await importOriginal()),
  readGoproRoute: vi.fn(),
}));

// Three 100 s chapters, back to back, a GPS point a second
const chapter = (n) => ({
  name: `GX0${n}0001`,
  hasTimes: true,
  droppedPoints: 0,
  videoDuration: 100,
  points: Array.from({ length: 100 }, (_, i) => ({
    lon: -3 + (n * 100 + i) * 0.0001,
    lat: 54.5,
    ele: 100,
    speed: 8,
    time: R0 + ((n - 1) * 100 + i) * 1000,
    videoTime: i,
  })),
});
const url = (n) => `blob:GX0${n}0001.MP4`;
const files = [1, 2, 3].map((n) => ({ name: `GX0${n}0001.MP4`, size: 1 }));

const route = () => get(routeStore);
const clock = () => get(clockStore);

let frames;
let player;
let a;
let b;

beforeEach(async () => {
  readGoproRoute.mockReset();
  readGoproRoute.mockImplementation(async (f) => chapter(Number(f.name[3])));
  URL.createObjectURL = vi.fn((f) => `blob:${f.name}`);
  URL.revokeObjectURL = vi.fn();
  frames = installFrameClock();
  player = createPlayer(() => createFakeMap());
  await player.loadFile(files);
  a = createFakeVideo({ duration: 100 });
  b = createFakeVideo({ duration: 100 });
  player.setVideoElements([a, b]);
});

afterEach(() => {
  delete URL.createObjectURL;
  delete URL.revokeObjectURL;
});

describe('preloading the next chapter', () => {
  it('shows chapter 1 and preloads chapter 2 in the hidden element', () => {
    expect(a.src).toBe(url(1));
    expect(b.src).toBe(url(2));
    expect(route().videoSlot).toBe(0);
    expect(b.paused).toBe(true);
  });

  it('swaps to the preloaded chapter when one ends, without reloading it', () => {
    a.play();
    a.advance(99.5);
    a.end();
    expect(route().videoSlot).toBe(1);
    expect(route().activeVideo).toBe(1);
    expect(b.sources).toEqual([url(2)]); // loaded once, in advance
    expect(b.paused).toBe(false);
    expect(route().paused).toBe(false);
    // The element that just finished now preloads chapter 3
    expect(a.src).toBe(url(3));
    b.advance(5);
    frames.frames(1);
    expect(clock().videoTime).toBe(105);
    expect(route().position).toBe(105);
  });

  it('keeps alternating through every chapter, and stops after the last', () => {
    a.play();
    a.end(); // 1 → 2, now in b
    b.end(); // 2 → 3, now in a
    expect(route().videoSlot).toBe(0);
    expect(route().activeVideo).toBe(2);
    expect(a.sources).toEqual([url(1), url(3)]);
    expect(a.paused).toBe(false);
    a.end(); // the last chapter
    expect(route().paused).toBe(true);
    expect(b.sources).toEqual([url(2)]); // nothing left to preload
  });

  it('ignores events from the hidden element', () => {
    b.dispatchEvent(new Event('ended'));
    b.dispatchEvent(new Event('play'));
    b.currentTime = 40; // 'seeked'
    expect(route().activeVideo).toBe(0);
    expect(route().paused).toBe(true);
    expect(clock().videoTime).toBe(0);
  });

  it('swaps when seeking into the preloaded chapter', () => {
    a.play();
    player.seekVideoTime(130);
    expect(route().videoSlot).toBe(1);
    expect(b.currentTime).toBe(30);
    expect(b.paused).toBe(false);
    expect(a.paused).toBe(true); // stopped quietly...
    expect(route().paused).toBe(false); // ...without pausing playback
  });

  it('loads a chapter that is not preloaded into the visible element, then preloads the next', () => {
    player.seekVideoTime(250); // chapter 3, while chapter 2 is preloaded
    expect(route().videoSlot).toBe(0);
    expect(a.src).toBe(url(3));
    expect(a.currentTime).toBe(50);
    expect(route().position).toBe(250);
    // Nothing after chapter 3, so the hidden element keeps what it had
    expect(b.sources).toEqual([url(2)]);
  });

  it('goes back to chapter 1 on Restart, preloading chapter 2 again', () => {
    a.play();
    a.end(); // into chapter 2, in b; a preloads chapter 3
    player.restart();
    expect(route().activeVideo).toBe(0);
    const visible = route().videoSlot === 0 ? a : b;
    const hidden = visible === a ? b : a;
    expect(visible.src).toBe(url(1));
    expect(visible.paused).toBe(false);
    expect(hidden.src).toBe(url(2));
  });
});
