import { describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import { initialSettings, nextOverlayVideo, normalizeSettings } from '../../src/stores/settingsStore.js';

const KEY = 'gpx-viewer:settings';

// The store reads localStorage when first imported, as on a page load
const reload = async () => {
  vi.resetModules();
  return (await import('../../src/stores/settingsStore.js')).settingsStore;
};

describe('settingsStore', () => {
  it('starts with stats on, terrain elevation, and no video in overlay mode', async () => {
    expect(get(await reload())).toEqual({
      showStats: true,
      elevationSource: 'terrain',
      skipStops: false,
      overlayVideo: 'off',
      overlayCorner: 'top-right',
      overlayVideoSize: 'medium',
      muteVideo: false,
    });
  });

  it('saves every change and restores it after a reload', async () => {
    const changed = {
      showStats: false,
      elevationSource: 'file',
      skipStops: true,
      overlayVideo: 'main',
      overlayCorner: 'bottom-left',
      overlayVideoSize: 'large',
      muteVideo: true,
    };
    const store = await reload();
    store.set(changed);
    expect(JSON.parse(localStorage.getItem(KEY))).toEqual(changed);
    expect(get(await reload())).toEqual(changed);
  });

  it('falls back to defaults for missing, corrupt or unknown saved values', async () => {
    localStorage.setItem(KEY, '{not json');
    expect(get(await reload())).toEqual(initialSettings());
    localStorage.setItem(KEY, JSON.stringify({ showStats: 'yes', elevationSource: 'moon' }));
    expect(get(await reload())).toEqual(initialSettings());
    localStorage.setItem(KEY, JSON.stringify({ showStats: false }));
    expect(get(await reload())).toEqual({ ...initialSettings(), showStats: false });
  });

  it('keeps working when storage is unavailable', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    const store = await reload();
    expect(get(store)).toEqual(initialSettings());
    expect(() => store.set({ showStats: false, elevationSource: 'file' })).not.toThrow();
  });
});

describe('normalizeSettings', () => {
  it('keeps only valid fields', () => {
    expect(normalizeSettings({ showStats: false, elevationSource: 'file', skipStops: true, extra: 1 })).toEqual({
      ...initialSettings(),
      showStats: false,
      elevationSource: 'file',
      skipStops: true,
    });
    expect(normalizeSettings({ skipStops: 'yes' }).skipStops).toBe(false);
    expect(
      normalizeSettings({ overlayVideo: 'sideways', overlayCorner: 'middle', overlayVideoSize: 'toString', muteVideo: 1 })
    ).toEqual(initialSettings());
    expect(normalizeSettings(null)).toEqual(initialSettings());
  });
});

describe('nextOverlayVideo', () => {
  it('cycles off, inset, main, then off again', () => {
    expect(nextOverlayVideo('off')).toBe('inset');
    expect(nextOverlayVideo('inset')).toBe('main');
    expect(nextOverlayVideo('main')).toBe('off');
  });
});
