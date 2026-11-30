// Runs in Europe/London: the test ride starts at 11:00:00 BST.
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { tick } from 'svelte';
import VideoSync from '../../src/components/VideoSync.svelte';
import { routeStore } from '../../src/stores/routeStore.js';
import { clockStore } from '../../src/stores/clockStore.js';
import { createFakePlayer, setLoadedRide, typeAndCommit } from '../helpers/ui.js';

const MIN = 60 * 1000;

// Two sync points: the second (a cut at 2:00 to ride +10 min, at 2x) is on screen
const setup = () => {
  const player = createFakePlayer();
  const ride = setLoadedRide();
  const t0 = ride.times[0];
  const points = [
    { videoTime: 0, rideTime: t0, rate: 1 },
    { videoTime: 120, rideTime: t0 + 10 * MIN, rate: 2 },
  ];
  routeStore.update((s) => ({ ...s, syncPoints: points }));
  clockStore.set({ videoTime: 130, rideTime: t0 + 10 * MIN + 20000 });
  render(VideoSync, { player });
  return { player, t0, points };
};

const field = (label) => screen.getByLabelText(label);
const rows = () => screen.getAllByRole('row').slice(1); // skip the header

describe('VideoSync', () => {
  it('asks for a timed file when there are no timestamps', () => {
    setLoadedRide({ timed: false });
    render(VideoSync, { player: createFakePlayer() });
    expect(screen.getByText(/Load a GPX file with timestamps/)).toBeTruthy();
    expect(field('At video time').disabled).toBe(true);
    expect(field('Go to video time').disabled).toBe(true);
  });

  it('asks for Real-time when it is off', () => {
    setLoadedRide({ realTime: false });
    render(VideoSync, { player: createFakePlayer() });
    expect(screen.getByText(/Turn on Real-time/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add sync point' }).disabled).toBe(true);
  });

  it('shows the video timecode and ride clock', () => {
    setup();
    expect(screen.getByText('0:02:10.0')).toBeTruthy();
    expect(screen.getByText('11:10:20')).toBeTruthy();
  });

  it('lists the sync points and highlights the one on screen', () => {
    setup();
    expect(rows()).toHaveLength(2);
    expect(field('Video time of sync point 2').value).toBe('0:02:00.0');
    expect(field('Ride clock of sync point 2').value).toBe('11:10:00');
    expect(field('Playback rate of sync point 2').value).toBe('2');
    expect(rows()[1].classList.contains('active')).toBe(true);
    expect(rows()[0].classList.contains('active')).toBe(false);
  });

  it('updates a point when a field is edited', async () => {
    const { player, t0, points } = setup();
    await typeAndCommit(field('Ride clock of sync point 1'), '11:00:30');
    expect(player.setSyncPoints).toHaveBeenLastCalledWith([{ ...points[0], rideTime: t0 + 30000 }, points[1]]);
    await typeAndCommit(field('Video time of sync point 2'), '2:30');
    expect(player.setSyncPoints).toHaveBeenLastCalledWith([points[0], { ...points[1], videoTime: 150 }]);
  });

  it('flags invalid text and does not apply it', async () => {
    const { player } = setup();
    await typeAndCommit(field('Ride clock of sync point 1'), '99:99');
    expect(player.setSyncPoints).not.toHaveBeenCalled();
    // Carbon re-renders the input when it turns invalid, so look it up again
    const input = field('Ride clock of sync point 1');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.value).toBe('99:99'); // what was typed stays, for fixing
  });

  it('removes a point, but never the last one', async () => {
    const { player, points } = setup();
    await fireEvent.click(screen.getByRole('button', { name: 'Remove sync point 2' }));
    expect(player.setSyncPoints).toHaveBeenCalledWith([points[0]]);

    routeStore.update((s) => ({ ...s, syncPoints: [points[0]] }));
    await tick();
    expect(screen.getByRole('button', { name: 'Remove sync point 1' }).disabled).toBe(true);
  });

  it('nudges the point on screen', async () => {
    const { player, points } = setup();
    await fireEvent.click(screen.getByRole('button', { name: '+1 s' }));
    expect(player.setSyncPoints).toHaveBeenCalledWith([points[0], { ...points[1], rideTime: points[1].rideTime + 1000 }]);
    await fireEvent.click(screen.getByRole('button', { name: '−0.1 s' }));
    expect(player.setSyncPoints).toHaveBeenLastCalledWith([points[0], { ...points[1], rideTime: points[1].rideTime - 100 }]);
  });

  it('adds a point and jumps to it', async () => {
    const { player, t0, points } = setup();
    await fireEvent.input(field('At video time'), { target: { value: '0:05:00' } });
    await fireEvent.input(field('Show ride clock'), { target: { value: '11:20:00' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Add sync point' }));
    expect(player.setSyncPoints).toHaveBeenCalledWith(
      [...points, { videoTime: 300, rideTime: t0 + 20 * MIN, rate: 1 }],
      300
    );
    expect(field('At video time').value).toBe('');
  });

  it('fills the add form from the current video time and map position', async () => {
    setup();
    await fireEvent.click(screen.getByRole('button', { name: 'Use the current video time' }));
    await fireEvent.click(screen.getByRole('button', { name: "Use the map's current position" }));
    expect(field('At video time').value).toBe('0:02:10.0');
    expect(field('Show ride clock').value).toBe('11:10:20');
    expect(field('Rate ×').value).toBe('2'); // rate of the point on screen
  });

  it('flags missing fields in the add form', async () => {
    const { player } = setup();
    await fireEvent.click(screen.getByRole('button', { name: 'Add sync point' }));
    expect(player.setSyncPoints).not.toHaveBeenCalled();
    expect(field('At video time').getAttribute('aria-invalid')).toBe('true');
    expect(field('Show ride clock').getAttribute('aria-invalid')).toBe('true');
  });

  it('jumps to a typed video time on Enter', async () => {
    const { player } = setup();
    const input = field('Go to video time');
    await fireEvent.input(input, { target: { value: '1:00' } });
    await fireEvent.keyDown(input, { key: 'Enter' });
    expect(player.seekVideoTime).toHaveBeenCalledWith(60);
  });

  it('does not lose half-typed text when playback updates the stores', async () => {
    setup();
    await fireEvent.input(field('At video time'), { target: { value: '0:0' } });
    await fireEvent.input(field('Ride clock of sync point 1'), { target: { value: '11:0' } });
    routeStore.update((s) => ({ ...s, position: s.position + 5 }));
    clockStore.set({ videoTime: 140, rideTime: 0 });
    await tick();
    expect(field('At video time').value).toBe('0:0');
    expect(field('Ride clock of sync point 1').value).toBe('11:0');
    expect(within(rows()[1]).getByLabelText('Ride clock of sync point 2').value).toBe('11:10:00');
  });
});
