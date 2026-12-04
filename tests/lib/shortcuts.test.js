import { describe, expect, it } from 'vitest';
import { shortcutFor } from '../../src/lib/shortcuts.js';

const key = (k, extra = {}) => ({ key: k, target: document.body, ...extra });

describe('shortcutFor', () => {
  it('toggles overlay with O in either mode', () => {
    expect(shortcutFor(key('o'), { overlay: false })).toBe('toggleOverlay');
    expect(shortcutFor(key('O'), { overlay: true })).toBe('toggleOverlay');
  });

  it('only handles Esc, Space and R in overlay mode', () => {
    for (const k of ['Escape', ' ', 'r']) expect(shortcutFor(key(k), { overlay: false })).toBeNull();
    expect(shortcutFor(key('Escape'), { overlay: true })).toBe('exitOverlay');
    expect(shortcutFor(key(' '), { overlay: true })).toBe('togglePause');
    expect(shortcutFor(key('R'), { overlay: true })).toBe('restart');
  });

  it('shows the hint again with H, only in overlay mode', () => {
    expect(shortcutFor(key('h'), { overlay: false })).toBeNull();
    expect(shortcutFor(key('H'), { overlay: true })).toBe('showHint');
  });

  it('cycles the video layout with V, only in overlay mode', () => {
    expect(shortcutFor(key('v'), { overlay: false })).toBeNull();
    expect(shortcutFor(key('V'), { overlay: true })).toBe('cycleOverlayVideo');
  });

  it('ignores keys typed into fields', () => {
    for (const tag of ['input', 'textarea', 'select']) {
      const target = document.createElement(tag);
      expect(shortcutFor(key('o', { target }), { overlay: true })).toBeNull();
    }
  });

  it('ignores keys with Ctrl, Cmd or Alt, and other keys', () => {
    expect(shortcutFor(key('o', { metaKey: true }), { overlay: false })).toBeNull();
    expect(shortcutFor(key('r', { ctrlKey: true }), { overlay: true })).toBeNull();
    expect(shortcutFor(key('o', { altKey: true }), { overlay: true })).toBeNull();
    expect(shortcutFor(key('x'), { overlay: true })).toBeNull();
  });
});
