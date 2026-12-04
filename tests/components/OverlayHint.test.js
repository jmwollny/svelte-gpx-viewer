import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import { tick } from 'svelte';
import OverlayHint from '../../src/components/OverlayHint.svelte';
import { hintRequests, overlayStore } from '../../src/stores/overlayStore.js';
import { installFrameClock } from '../helpers/browser.js';

describe('OverlayHint', () => {
  it('is hidden outside overlay mode', () => {
    render(OverlayHint);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('shows the shortcuts on entering overlay mode, then fades out', async () => {
    vi.useFakeTimers();
    const frames = installFrameClock(); // drives the fade transition
    render(OverlayHint, { duration: 1000 });
    overlayStore.set(true);
    await tick();
    expect(screen.getByRole('status').textContent).toMatch(/Space.*play\/pause.*Esc.*exit overlay/s);

    vi.advanceTimersByTime(1000);
    await tick();
    frames.frames(40, 16); // past the 400 ms fade
    await tick();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('shows again when asked (H), for the full time from then', async () => {
    vi.useFakeTimers();
    const frames = installFrameClock();
    const fadeOut = async () => {
      await tick();
      frames.frames(40, 16);
      await tick();
    };
    render(OverlayHint, { duration: 1000 });
    overlayStore.set(true);
    await tick();
    vi.advanceTimersByTime(1000);
    await fadeOut();
    expect(screen.queryByRole('status')).toBeNull();

    hintRequests.update((n) => n + 1);
    await tick();
    expect(screen.getByRole('status').textContent).toMatch(/H\s*this help/);
    vi.advanceTimersByTime(600);
    hintRequests.update((n) => n + 1); // asked again before it fades
    await tick();
    vi.advanceTimersByTime(600);
    await tick();
    expect(screen.getByRole('status')).toBeTruthy();
    vi.advanceTimersByTime(400);
    await fadeOut();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('ignores requests outside overlay mode', async () => {
    render(OverlayHint);
    hintRequests.update((n) => n + 1);
    await tick();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('hides at once when leaving overlay mode', async () => {
    const frames = installFrameClock();
    render(OverlayHint);
    overlayStore.set(true);
    await tick();
    overlayStore.set(false);
    await tick();
    frames.frames(40, 16);
    await tick();
    expect(screen.queryByRole('status')).toBeNull();
  });
});
