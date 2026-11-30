import { writable } from 'svelte/store';

// Display preferences, independent of the loaded ride.
export const initialSettings = () => ({
  showStats: true, // speed and elevation laid over the map
});

export const settingsStore = writable(initialSettings());
