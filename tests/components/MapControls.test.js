import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { get } from 'svelte/store';
import { tick } from 'svelte';
import MapControls from '../../src/components/MapControls.svelte';
import { routeStore } from '../../src/stores/routeStore.js';
import { overlayStore } from '../../src/stores/overlayStore.js';
import { settingsStore } from '../../src/stores/settingsStore.js';
import { OVERVIEW } from '../../src/lib/camera.js';
import { chooseFile, createFakePlayer, setLoadedRide } from '../helpers/ui.js';
import { gpxFile } from '../helpers/gpx.js';

const button = (name) => screen.getByRole('button', { name });
const controls = ['Play', 'Restart', 'Overlay', 'Zoom in', 'Zoom out', 'Reset zoom', 'Show overview'];

describe('MapControls', () => {
  it('disables everything except Load GPX until a route is loaded', () => {
    render(MapControls, { player: createFakePlayer() });
    expect(screen.getByText('Load a GPX file to start.')).toBeTruthy();
    for (const name of controls) expect(button(name).disabled, name).toBe(true);
    expect(screen.getByLabelText('Real-time').disabled).toBe(true);
    expect(screen.getByText('Load GPX')).toBeTruthy();
    expect(document.querySelector('input[type=file]').disabled).toBe(false);
  });

  it('enables the controls once a route is loaded', async () => {
    render(MapControls, { player: createFakePlayer() });
    setLoadedRide();
    await tick();
    for (const name of controls) expect(button(name).disabled, name).toBe(false);
    expect(screen.getByLabelText('Real-time').disabled).toBe(false);
    expect(screen.queryByText('Load a GPX file to start.')).toBeNull();
  });

  it('keeps Real-time disabled for a file without timestamps', async () => {
    render(MapControls, { player: createFakePlayer() });
    setLoadedRide({ timed: false });
    await tick();
    expect(button('Play').disabled).toBe(false);
    expect(screen.getByLabelText('Real-time').disabled).toBe(true);
  });

  it('shows Play when paused and Pause when playing', async () => {
    render(MapControls, { player: createFakePlayer() });
    setLoadedRide();
    await tick();
    expect(button('Play')).toBeTruthy();
    routeStore.update((s) => ({ ...s, paused: false }));
    await tick();
    expect(button('Pause')).toBeTruthy();
  });

  it('calls the player for each control', async () => {
    const player = createFakePlayer();
    render(MapControls, { player });
    setLoadedRide();
    await tick();
    await fireEvent.click(button('Play'));
    await fireEvent.click(button('Restart'));
    await fireEvent.click(button('Zoom in'));
    await fireEvent.click(button('Zoom out'));
    await fireEvent.click(button('Reset zoom'));
    await fireEvent.click(button('Show overview'));
    await fireEvent.click(screen.getByLabelText('Real-time'));
    expect(player.togglePause).toHaveBeenCalledOnce();
    expect(player.restart).toHaveBeenCalledOnce();
    expect(player.zoomBy.mock.calls).toEqual([[1], [-1]]);
    expect(player.resetView).toHaveBeenCalledOnce();
    expect(player.setView.mock.calls).toEqual([[OVERVIEW]]);
    expect(player.toggleRealTime).toHaveBeenCalledWith(false);
  });

  it('switches the speed and elevation overlay on and off once a route is loaded', async () => {
    render(MapControls, { player: createFakePlayer() });
    const checkbox = () => screen.getByLabelText('Show speed and elevation on the map');
    expect(checkbox().disabled).toBe(true);
    setLoadedRide();
    await tick();
    expect(checkbox().disabled).toBe(false);
    expect(checkbox().checked).toBe(true);
    await fireEvent.click(checkbox());
    expect(get(settingsStore).showStats).toBe(false);
    await fireEvent.click(checkbox());
    expect(get(settingsStore).showStats).toBe(true);
  });

  it('turns on overlay mode', async () => {
    render(MapControls, { player: createFakePlayer() });
    setLoadedRide();
    await tick();
    await fireEvent.click(button('Overlay'));
    expect(get(overlayStore)).toBe(true);
  });

  it('loads the chosen file', async () => {
    const player = createFakePlayer();
    render(MapControls, { player });
    const file = gpxFile('ride.gpx', '<gpx/>');
    await chooseFile(document.querySelector('input[type=file]'), file);
    expect(player.loadGpxFile).toHaveBeenCalledWith(file);
  });

  it('says why a file could not be loaded', async () => {
    const alert = vi.fn();
    vi.stubGlobal('alert', alert);
    const player = createFakePlayer();
    player.loadGpxFile.mockRejectedValue(new Error('no track points found'));
    render(MapControls, { player });
    await chooseFile(document.querySelector('input[type=file]'), gpxFile('bad.gpx', ''));
    await waitFor(() => expect(alert).toHaveBeenCalledWith('Could not load bad.gpx: no track points found'));
  });
});
