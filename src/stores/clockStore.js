import { writable } from 'svelte/store';

// Updated every frame during real-time playback. It is kept apart from
// routeStore so that only the timecode display re-renders at frame rate.
export const clockStore = writable({
  videoTime: null, // seconds into the video
  rideTime: null, // epoch ms on the ride
});
