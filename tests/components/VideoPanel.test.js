import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/svelte';
import { tick } from 'svelte';
import VideoPanel from '../../src/components/VideoPanel.svelte';
import { routeStore } from '../../src/stores/routeStore.js';
import { createFakePlayer, setLoadedRide } from '../helpers/ui.js';

const clip = (name, offset = 0) => ({
  url: `blob:${name}`,
  name,
  syncedBy: 'gps',
  duration: 60,
  rideStart: 0,
  offset,
});
const showVideos = (...names) =>
  routeStore.update((s) => ({ ...s, videos: names.map((n, i) => clip(n, i * 60)), activeVideo: 0 }));
const videoElement = () => screen.queryByTestId('video');
const fakePlayer = () => ({ ...createFakePlayer(), setVideoElement: vi.fn() });
const lastAttached = (player) => player.setVideoElement.mock.calls.at(-1)[0];

const renderWith = async (...names) => {
  const player = fakePlayer();
  setLoadedRide();
  showVideos(...names);
  render(VideoPanel, { player });
  await tick();
  return player;
};

describe('VideoPanel', () => {
  it('shows nothing for a GPX route', () => {
    setLoadedRide();
    render(VideoPanel, { player: fakePlayer() });
    expect(videoElement()).toBeNull();
  });

  it('shows a video with its own controls and hands it to the player, which picks the clip', async () => {
    const player = await renderWith('GX010001.MP4');
    expect(videoElement().hasAttribute('controls')).toBe(true);
    expect(videoElement().hasAttribute('src')).toBe(false); // the player sets it
    expect(lastAttached(player)).toBe(videoElement());
  });

  it('says which clip is playing when there are several', async () => {
    await renderWith('GX010001.MP4', 'GX020001.MP4', 'GX030001.MP4');
    expect(screen.getByText('Clip 1 of 3: GX010001.MP4')).toBeTruthy();
    routeStore.update((s) => ({ ...s, activeVideo: 1 }));
    await tick();
    expect(screen.getByText('Clip 2 of 3: GX020001.MP4')).toBeTruthy();
  });

  it('does not label a single clip', async () => {
    await renderWith('GX010001.MP4');
    expect(screen.queryByText(/Clip 1 of/)).toBeNull();
  });

  it('explains a clip the browser cannot play, and lets the map play on its own', async () => {
    const player = await renderWith('GX010001.MP4');
    await fireEvent.error(videoElement());
    expect(screen.getByRole('alert').textContent).toMatch(/can't play GX010001\.MP4.*\.LRV previews/s);
    expect(lastAttached(player)).toBeNull();
  });

  it('keeps the failure through playback updates, and gives new clips a fresh chance', async () => {
    const player = await renderWith('GX010001.MP4');
    await fireEvent.error(videoElement());
    routeStore.update((s) => ({ ...s, position: s.position + 1 })); // happens many times a second
    await tick();
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(lastAttached(player)).toBeNull();

    showVideos('GX020001.MP4');
    await tick();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(lastAttached(player)).toBe(videoElement());
  });

  it('lets go of the video when the clips go away', async () => {
    const player = await renderWith('GX010001.MP4');
    routeStore.update((s) => ({ ...s, videos: [] }));
    await tick();
    expect(videoElement()).toBeNull();
    expect(lastAttached(player)).toBeNull();
  });
});
