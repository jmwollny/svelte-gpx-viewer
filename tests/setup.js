import { afterEach, beforeEach, vi } from 'vitest';
import { cleanup } from '@testing-library/svelte';
import { initialRouteState, routeStore } from '../src/stores/routeStore.js';
import { clockStore, initialClockState } from '../src/stores/clockStore.js';
import { hintRequests, overlayStore } from '../src/stores/overlayStore.js';
import { initialSettings, settingsStore } from '../src/stores/settingsStore.js';
import { initialTerrainState, terrainStore } from '../src/stores/terrainStore.js';

// The stores are app-wide singletons: give every test a fresh start.
beforeEach(() => {
  routeStore.set(initialRouteState());
  clockStore.set(initialClockState());
  overlayStore.set(false);
  hintRequests.set(0);
  settingsStore.set(initialSettings());
  terrainStore.set(initialTerrainState());
  // Last, as resetting settingsStore saves it
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
