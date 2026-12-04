import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/svelte';
import { tick } from 'svelte';
import VideoPanel from '../../src/components/VideoPanel.svelte';
import { routeStore } from '../../src/stores/routeStore.js';
import { settingsStore } from '../../src/stores/settingsStore.js';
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
const fakePlayer = () => createFakePlayer();
const lastAttached = (player) => player.setVideoElements.mock.calls.at(-1)[0];
const standbyElement = () => screen.queryByTestId('video-standby');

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
    // Both elements: the visible one, and the one that preloads the next clip
    expect(lastAttached(player)).toEqual([videoElement(), standbyElement()]);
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
    expect(lastAttached(player)).toEqual([videoElement(), standbyElement()]);
  });

  it('shows whichever element the player says is visible, hiding the preloading one', async () => {
    await renderWith('GX010001.MP4', 'GX020001.MP4');
    const [first, second] = document.querySelectorAll('video');
    expect(first.classList.contains('standby')).toBe(false);
    expect(second.classList.contains('standby')).toBe(true);
    expect(second.getAttribute('aria-hidden')).toBe('true');
    expect(videoElement()).toBe(first);

    routeStore.update((s) => ({ ...s, videoSlot: 1 })); // the player swapped them
    await tick();
    expect(first.classList.contains('standby')).toBe(true);
    expect(second.classList.contains('standby')).toBe(false);
    expect(videoElement()).toBe(second);
  });

  it('treats an error from the preloading element like any other', async () => {
    const player = await renderWith('GX010001.MP4', 'GX020001.MP4');
    await fireEvent.error(standbyElement());
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(lastAttached(player)).toBeNull();
  });

  it('lets go of the video when the clips go away', async () => {
    const player = await renderWith('GX010001.MP4');
    routeStore.update((s) => ({ ...s, videos: [] }));
    await tick();
    expect(videoElement()).toBeNull();
    expect(lastAttached(player)).toBeNull();
  });

  it('mutes both videos when the setting is on', async () => {
    await renderWith('GX010001.MP4', 'GX020001.MP4');
    const both = () => [videoElement(), standbyElement()];
    expect(both().map((v) => v.muted)).toEqual([false, false]);
    settingsStore.update((s) => ({ ...s, muteVideo: true }));
    await tick();
    expect(both().map((v) => v.muted)).toEqual([true, true]);
  });

  it('can leave out the browser controls', async () => {
    setLoadedRide();
    showVideos('GX010001.MP4');
    render(VideoPanel, { player: fakePlayer(), controls: false });
    await tick();
    expect(videoElement().controls).toBe(false);
  });
});
