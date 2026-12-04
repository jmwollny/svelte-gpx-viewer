import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/svelte';
import { get } from 'svelte/store';
import { tick } from 'svelte';
import OverlayVideoOptions from '../../src/components/OverlayVideoOptions.svelte';
import { routeStore } from '../../src/stores/routeStore.js';
import { settingsStore } from '../../src/stores/settingsStore.js';
import { setLoadedRide } from '../helpers/ui.js';

const withVideo = async () => {
  setLoadedRide();
  routeStore.update((s) => ({
    ...s,
    videos: [{ url: 'blob:x', name: 'GX010001.MP4', syncedBy: 'gps', duration: 30, rideStart: 0, offset: 0 }],
  }));
  await tick();
};
const field = (label) => screen.getByLabelText(label);

describe('OverlayVideoOptions', () => {
  it('is not shown without a video', async () => {
    render(OverlayVideoOptions);
    setLoadedRide();
    await tick();
    expect(screen.queryByTestId('overlay-video-options')).toBeNull();
  });

  it('sets the layout, corner and size, which only apply once the video is shown', async () => {
    render(OverlayVideoOptions);
    await withVideo();
    expect(field('Video in overlay').value).toBe('off');
    expect(field('Corner').disabled).toBe(true);
    expect(field('Size').disabled).toBe(true);

    await fireEvent.change(field('Video in overlay'), { target: { value: 'main' } });
    expect(get(settingsStore).overlayVideo).toBe('main');
    expect(field('Corner').disabled).toBe(false);
    await fireEvent.change(field('Corner'), { target: { value: 'bottom-right' } });
    await fireEvent.change(field('Size'), { target: { value: 'small' } });
    expect(get(settingsStore)).toMatchObject({ overlayCorner: 'bottom-right', overlayVideoSize: 'small' });
  });

  it('mutes the video', async () => {
    render(OverlayVideoOptions);
    await withVideo();
    await fireEvent.click(field("Mute the video's sound"));
    expect(get(settingsStore).muteVideo).toBe(true);
  });
});
