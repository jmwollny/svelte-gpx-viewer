import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/svelte';
import { tick } from 'svelte';
import RouteSlider from '../../src/components/RouteSlider.svelte';
import { routeStore } from '../../src/stores/routeStore.js';
import { createFakePlayer, setLoadedRide } from '../helpers/ui.js';

const setPosition = async (position) => {
  routeStore.update((s) => ({ ...s, position }));
  await tick();
};

describe('RouteSlider', () => {
  it('follows playback without seeking', async () => {
    // Seeking on every move would seek a playing video back to the start of
    // each GPS point, so it stutters
    const player = createFakePlayer();
    render(RouteSlider, { player });
    setLoadedRide();
    await tick();
    for (const position of [1, 2, 3, 10]) await setPosition(position);
    expect(screen.getByRole('slider').getAttribute('aria-valuenow')).toBe('10');
    expect(player.seek).not.toHaveBeenCalled();
    expect(player.stop).not.toHaveBeenCalled();
  });

  it('seeks to the point the user moves it to', async () => {
    const player = createFakePlayer();
    render(RouteSlider, { player });
    setLoadedRide();
    await setPosition(10);
    await fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowRight' });
    expect(player.seek).toHaveBeenCalledOnce();
    expect(player.seek).toHaveBeenCalledWith(11);
  });
});
