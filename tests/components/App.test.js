// The whole app with a stand-in for Mapbox (jsdom has no WebGL).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { get } from 'svelte/store';
import { tick } from 'svelte';
import { routeStore } from '../../src/stores/routeStore.js';
import { overlayStore } from '../../src/stores/overlayStore.js';
import { settingsStore } from '../../src/stores/settingsStore.js';
import { installFrameClock } from '../helpers/browser.js';
import { gpxFile, makeRide, RIDE_START } from '../helpers/gpx.js';
import { chooseFile } from '../helpers/ui.js';

const mapbox = vi.hoisted(() => ({ resize: vi.fn(), handlers: {} }));
vi.mock('mapbox-gl', () => ({
  Map: class {
    on(event, handler) {
      mapbox.handlers[event] = handler;
    }
    remove() {}
    resize() {
      mapbox.resize();
    }
    getSource() {}
    panTo() {}
    jumpTo() {}
  },
}));

const { default: App } = await import('../../src/App.svelte');

const main = () => document.getElementById('main');
const press = (key, target = window) => fireEvent.keyDown(target, { key });
const inOverlay = () => main().classList.contains('overlay');

const loadRide = async (ride = makeRide({ count: 200 }), name = 'ride.gpx') => {
  const loadsBefore = get(routeStore).loadId;
  await chooseFile(document.querySelector('input[type=file]'), gpxFile(name, ride.text));
  await waitFor(() => expect(get(routeStore).loadId).toBe(loadsBefore + 1));
  await tick();
};

beforeEach(() => {
  installFrameClock();
  mapbox.resize.mockClear();
  render(App);
});

describe('App before a file is loaded', () => {
  it('shows the controls with Play disabled', () => {
    expect(screen.getByText('GPX route viewer')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Play' }).disabled).toBe(true);
  });

  it('does not enter overlay mode', async () => {
    await press('o');
    expect(get(overlayStore)).toBe(false);
  });

  it('lays out the panels as Playback, Ride, Video sync', () => {
    const titles = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(titles).toEqual(['Playback', 'Ride', 'Video sync']);
  });
});

describe('with GoPro video', () => {
  it('makes the map the same 16:9 box as the video, and back to a square without', async () => {
    await loadRide();
    const rightPanel = () => screen.getByTestId('video-slot').parentElement;
    expect(screen.getByTestId('map').classList.contains('wide')).toBe(false);
    expect(rightPanel().classList.contains('with-video')).toBe(false);
    routeStore.update((s) => ({
      ...s,
      videos: [{ url: 'blob:x', name: 'GX010001.MP4', syncedBy: 'gps', duration: 30, rideStart: 0, offset: 0 }],
    }));
    await tick();
    expect(screen.getByTestId('map').classList.contains('wide')).toBe(true);
    expect(rightPanel().classList.contains('with-video')).toBe(true);
    routeStore.update((s) => ({ ...s, videos: [] }));
    await tick();
    expect(screen.getByTestId('map').classList.contains('wide')).toBe(false);
  });
});

describe('speed and elevation on the map', () => {
  beforeEach(() => loadRide());

  it('appears over the map once a ride is loaded', () => {
    const stats = screen.getByTestId('ride-stats');
    expect(screen.getByTestId('map').contains(stats)).toBe(true);
    expect(stats.textContent).toMatch(/18\.0\s*km\/h/); // the test ride records 5 m/s
  });

  it('stays visible in overlay mode, where the recording happens', async () => {
    await press('o');
    expect(inOverlay()).toBe(true);
    expect(screen.getByTestId('ride-stats')).toBeTruthy();
  });

  it('re-reads the terrain height whenever the map settles', () => {
    expect(typeof mapbox.handlers.idle).toBe('function');
    expect(() => mapbox.handlers.idle()).not.toThrow();
  });

  it('is switched off from the Playback panel', async () => {
    await fireEvent.click(screen.getByLabelText('Show speed and elevation on the map'));
    expect(screen.queryByTestId('ride-stats')).toBeNull();
  });
});

describe('overlay mode', () => {
  beforeEach(() => loadRide());

  it('hides the controls and makes the map fill the window', async () => {
    expect(inOverlay()).toBe(false);
    await fireEvent.click(screen.getByRole('button', { name: 'Overlay' }));
    expect(inOverlay()).toBe(true);
    expect(screen.getByTestId('map').classList.contains('fill')).toBe(true);
    // The controls stay in the page (so typed text survives), just hidden
    expect(screen.getByTestId('controls')).toBeTruthy();
    await waitFor(() => expect(mapbox.resize).toHaveBeenCalled());
  });

  it('shows the shortcut hint', async () => {
    await press('o');
    expect(screen.getByRole('status').textContent).toMatch(/exit overlay/);
  });

  it('is left with Esc or O', async () => {
    await press('o');
    await press('Escape');
    expect(inOverlay()).toBe(false);
    await press('o');
    await press('O');
    expect(inOverlay()).toBe(false);
    expect(screen.getByTestId('map').classList.contains('fill')).toBe(false);
  });

  it('plays, pauses and restarts from the keyboard', async () => {
    await press('o');
    expect(get(routeStore).paused).toBe(false);
    await press(' ');
    expect(get(routeStore).paused).toBe(true);
    await press(' ');
    expect(get(routeStore).paused).toBe(false);
    routeStore.update((s) => ({ ...s, position: 50 }));
    await press('r');
    expect(get(routeStore).position).toBe(0);
  });

  it('shows the shortcut hint again with H', async () => {
    vi.useFakeTimers();
    await press('o');
    vi.advanceTimersByTime(3000);
    await tick();
    await press('h');
    expect(screen.getByRole('status').textContent).toMatch(/exit overlay/);
    vi.useRealTimers();
  });

  it('ignores shortcuts typed into a field', async () => {
    const input = screen.getByLabelText('Go to video time');
    await press('o', input);
    expect(inOverlay()).toBe(false);
  });

  it('ignores Space and R outside overlay mode', async () => {
    await press(' ');
    expect(get(routeStore).paused).toBe(false);
  });
});

describe('overlay mode with a GoPro video', () => {
  const withVideo = async () => {
    await loadRide();
    routeStore.update((s) => ({
      ...s,
      videos: [{ url: 'blob:x', name: 'GX010001.MP4', syncedBy: 'gps', duration: 30, rideStart: 0, offset: 0 }],
    }));
    await tick();
  };
  const layout = () => get(settingsStore).overlayVideo;
  const hasClass = (name) => main().classList.contains(name);
  const slotStyle = (testId) => screen.getByTestId(testId).getAttribute('style') ?? '';

  it('hides the video by default, so the map fills the window', async () => {
    await withVideo();
    await press('o');
    expect(hasClass('video-inset') || hasClass('video-main')).toBe(false);
    expect(screen.getByTestId('map').classList.contains('fill')).toBe(true);
  });

  it('cycles the layout with V: video in a corner, video filling the window, then off', async () => {
    await withVideo();
    await press('o');

    await press('v');
    expect(layout()).toBe('inset');
    expect(hasClass('video-inset')).toBe(true);
    expect(screen.getByTestId('map').classList.contains('fill')).toBe(true);
    expect(slotStyle('video-slot')).toMatch(/--inset-width: 33vw; top: 1\.5rem; right: 1\.5rem/);

    await press('v');
    expect(hasClass('video-main')).toBe(true);
    // The map becomes the 16:9 box in the corner
    expect(screen.getByTestId('map').classList.contains('fill')).toBe(false);
    expect(screen.getByTestId('map').classList.contains('wide')).toBe(true);
    expect(slotStyle('map-slot')).toMatch(/--inset-width: 33vw/);
    expect(slotStyle('video-slot')).toBe('');

    await press('v');
    expect(layout()).toBe('off');
    expect(hasClass('video-inset') || hasClass('video-main')).toBe(false);
  });

  it('puts the corner box where the settings say, at the size they say', async () => {
    settingsStore.update((s) => ({ ...s, overlayVideo: 'inset', overlayCorner: 'bottom-left', overlayVideoSize: 'large' }));
    await withVideo();
    await press('o');
    expect(slotStyle('video-slot')).toMatch(/--inset-width: 50vw; bottom: 1\.5rem; left: 1\.5rem/);
  });

  it('only lays out the video in overlay mode', async () => {
    settingsStore.update((s) => ({ ...s, overlayVideo: 'main' }));
    await withVideo();
    expect(hasClass('video-main')).toBe(false);
    expect(slotStyle('map-slot')).toBe('');
  });

  it('hides the video controls in overlay mode, so they are not recorded', async () => {
    await withVideo();
    expect(screen.getByTestId('video').controls).toBe(true);
    await press('o');
    expect(screen.getByTestId('video').controls).toBe(false);
    await press('Escape');
    expect(screen.getByTestId('video').controls).toBe(true);
  });

  it('mentions V in the hint', async () => {
    await withVideo();
    await press('o');
    expect(screen.getByRole('status').textContent).toMatch(/V\s*video layout/);
  });

  it('ignores V without a video', async () => {
    await loadRide();
    await press('o');
    await press('v');
    expect(layout()).toBe('off');
    expect(screen.getByRole('status').textContent).not.toMatch(/video layout/);
  });
});

describe('loading a second file', () => {
  it('shows the new route name and clears half-typed sync fields', async () => {
    await loadRide(makeRide({ count: 100, name: 'First' }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('First');
    await fireEvent.input(screen.getByLabelText('Go to video time'), { target: { value: '0:12:34' } });
    await fireEvent.input(screen.getByLabelText('At video time'), { target: { value: '0:05' } });

    await loadRide(makeRide({ count: 100, name: 'Second', start: RIDE_START + 86400000 }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Second');
    expect(screen.getByLabelText('Go to video time').value).toBe('');
    expect(screen.getByLabelText('At video time').value).toBe('');
  });

  it('keeps overlay text fields while toggling overlay mode', async () => {
    await loadRide();
    await fireEvent.input(screen.getByLabelText('At video time'), { target: { value: '0:05' } });
    await press('o');
    await press('Escape');
    expect(screen.getByLabelText('At video time').value).toBe('0:05');
  });
});
