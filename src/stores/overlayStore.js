import { writable } from 'svelte/store';

// Overlay mode hides the controls so the map fills the window, for recording.
export const overlayStore = writable(false);
