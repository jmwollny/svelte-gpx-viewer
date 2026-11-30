// Helpers for component tests.
import { vi } from 'vitest';
import { fireEvent } from '@testing-library/svelte';
import { initialRouteState, routeStore } from '../../src/stores/routeStore.js';
import { makeRide } from './gpx.js';

/** A player whose actions are all spies. */
export const createFakePlayer = () => ({
  loadFile: vi.fn().mockResolvedValue(undefined),
  togglePause: vi.fn(),
  stop: vi.fn(),
  restart: vi.fn(),
  seek: vi.fn(),
  seekVideoTime: vi.fn(),
  setSyncPoints: vi.fn().mockReturnValue(true),
  setTimeZone: vi.fn().mockReturnValue(true),
  setView: vi.fn(),
  resetView: vi.fn(),
  zoomBy: vi.fn(),
  toggleRealTime: vi.fn(),
  setVideoElements: vi.fn(),
});

/** Puts a loaded ride into the store, as the player would. */
export const setLoadedRide = ({ timed = true, realTime = timed, syncPoints, count = 60 } = {}) => {
  const ride = makeRide({ count });
  routeStore.set({
    ...initialRouteState(),
    loadId: 1,
    name: 'Test ride',
    coords: ride.coords,
    timestamps: timed ? ride.times : [],
    realTime,
    syncPoints: timed ? syncPoints ?? [{ videoTime: 0, rideTime: ride.times[0], rate: 1 }] : [],
  });
  return ride;
};

/** Chooses a file in a file input. */
export const chooseFile = (input, file) => {
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  return fireEvent.change(input);
};

/** Types into a text field the way a user would: input events, then change. */
export const typeAndCommit = async (input, text) => {
  await fireEvent.input(input, { target: { value: text } });
  await fireEvent.change(input);
};
