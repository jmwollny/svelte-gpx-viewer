import { writable } from 'svelte/store';

// Overlay mode hides the controls so the map fills the window, for recording.
export const overlayStore = writable(false);

// Counts requests (the H key) to show the overlay shortcut hint again
export const hintRequests = writable(0);
