import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/svelte';
import { tick } from 'svelte';
import VideoPanel from '../../src/components/VideoPanel.svelte';
import { routeStore } from '../../src/stores/routeStore.js';
import { createFakePlayer, setLoadedRide } from '../helpers/ui.js';

const showVideo = (name = 'GX010001.MP4') =>
  routeStore.update((s) => ({ ...s, video: { url: `blob:${name}`, name } }));
const videoElement = () => screen.queryByTestId('video');
const lastAttached = (player) => player.setVideoElement.mock.calls.at(-1)[0];

describe('VideoPanel', () => {
  it('shows nothing for a GPX route', () => {
    setLoadedRide();
    render(VideoPanel, { player: { ...createFakePlayer(), setVideoElement: () => {} } });
    expect(videoElement()).toBeNull();
  });

  it('plays the GoPro video with its own controls, and hands it to the player', async () => {
    const player = { ...createFakePlayer(), setVideoElement: vi.fn() };
    setLoadedRide();
    showVideo();
    render(VideoPanel, { player });
    await tick();
    expect(videoElement().getAttribute('src')).toBe('blob:GX010001.MP4');
    expect(videoElement().hasAttribute('controls')).toBe(true);
    expect(lastAttached(player)).toBe(videoElement());
  });

  it('explains a video the browser cannot play, and lets the map play on its own', async () => {
    const player = { ...createFakePlayer(), setVideoElement: vi.fn() };
    setLoadedRide();
    showVideo();
    render(VideoPanel, { player });
    await tick();
    await fireEvent.error(videoElement());
    expect(screen.getByRole('alert').textContent).toMatch(/can't play GX010001\.MP4.*\.LRV preview/s);
    expect(lastAttached(player)).toBeNull();
  });

  it('keeps the failure through playback updates, and gives a new video a fresh chance', async () => {
    const player = { ...createFakePlayer(), setVideoElement: vi.fn() };
    setLoadedRide();
    showVideo();
    render(VideoPanel, { player });
    await tick();
    await fireEvent.error(videoElement());
    routeStore.update((s) => ({ ...s, position: s.position + 1 })); // happens many times a second
    await tick();
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(lastAttached(player)).toBeNull();

    showVideo('GX020001.MP4');
    await tick();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(lastAttached(player)).toBe(videoElement());
    expect(videoElement().getAttribute('src')).toBe('blob:GX020001.MP4');
  });

  it('lets go of the video when it goes away', async () => {
    const player = { ...createFakePlayer(), setVideoElement: vi.fn() };
    setLoadedRide();
    showVideo();
    render(VideoPanel, { player });
    await tick();
    routeStore.update((s) => ({ ...s, video: null }));
    await tick();
    expect(videoElement()).toBeNull();
    expect(lastAttached(player)).toBeNull();
  });
});
