// Playback engine: loading a ride, play/pause, seeking, camera presets and
// video sync. It has no UI; components call these actions, and read state
// from routeStore and clockStore.
//
// There are two playback loops, both on requestAnimationFrame:
// - 'steps': advances one GPS point per frame.
// - 'realtime': advances a video clock (`videoTime`, seconds) with wall-clock
//   time. The sync points turn it into a ride time, and the per-point
//   timestamps decide where the marker is.

import { routeStore } from '../stores/routeStore.js';
import { clockStore } from '../stores/clockStore.js';
import { terrainStore } from '../stores/terrainStore.js';
import { parseGpx } from './gpx.js';
import { isGoproVideo, readGoproRoute } from './gopro.js';
import { indexAtTime, positionAtTime } from './timeline.js';
import { pointSpeeds } from './metrics.js';
import {
  defaultSyncPoints,
  normalizeSyncPoints,
  rideTimeAtVideoTime,
  videoEndTime,
  videoTimeAtRideTime,
} from './sync.js';
import { loadSyncPoints, loadTimeZone, saveSyncPoints, saveTimeZone } from './syncStorage.js';
import { browserTimeZone, isValidTimeZone } from './timezone.js';
import { createRouteLayer } from './routeLayer.js';
import { STEP_DURATION, defaultView, easeCamera, followCamera, resetCamera } from './camera.js';

/**
 * @param {() => import('mapbox-gl').Map | undefined} getMap the map, once MapView has created it
 */
export const createPlayer = (getMap) => {
  let state;
  routeStore.subscribe((s) => (state = s));
  const update = (changes) => routeStore.update((s) => ({ ...s, ...changes }));

  const layer = createRouteLayer(getMap);

  let animation = null; // requestAnimationFrame handle
  let mode = null; // 'steps' or 'realtime' while a loop runs
  let videoTime = null; // seconds into the video shown by real-time playback

  const hasRoute = () => state.coords.length > 0;
  const canSync = () => state.timestamps.length > 1 && state.syncPoints.length > 0;
  const rideEnd = () => state.timestamps[state.timestamps.length - 1];

  const stopLoop = () => {
    if (animation !== null) cancelAnimationFrame(animation);
    animation = null;
    mode = null;
  };

  const finish = () => {
    stopLoop();
    update({ paused: true });
  };

  // Ground height under the marker, from the map's elevation model. Only
  // written when it changes by a tenth of a metre, as this runs every frame.
  let terrainElevation = null;
  const refreshTerrain = () => {
    const map = getMap();
    const lngLat = layer.markerPosition();
    const value =
      map && lngLat && typeof map.queryTerrainElevation === 'function'
        ? map.queryTerrainElevation(lngLat, { exaggerated: false })
        : null;
    const elevation = Number.isFinite(value) ? Math.round(value * 10) / 10 : null;
    if (elevation !== terrainElevation) {
      terrainElevation = elevation;
      terrainStore.set({ elevation });
    }
  };

  const moveMarker = (lngLat) => {
    layer.setMarker(lngLat);
    refreshTerrain();
  };

  // Video time for what the map shows now. Worked out again from the point
  // index if the map was moved some other way (step playback, mode switch).
  const syncedVideoTime = () => {
    const ts = state.timestamps;
    const points = state.syncPoints;
    if (videoTime === null || indexAtTime(ts, rideTimeAtVideoTime(videoTime, points)) !== state.position) {
      return videoTimeAtRideTime(ts[state.position], points);
    }
    return videoTime;
  };

  // Shows point `index`: draws the line to it, puts the marker on it and eases
  // the camera there.
  const showPoint = (index) => {
    const lngLat = state.coords[index];
    layer.drawTo(index);
    moveMarker(lngLat);
    easeCamera(getMap(), lngLat, state, STEP_DURATION);
    return lngLat;
  };

  // Draws the ride as it was at the current `videoTime`: extends (or trims)
  // the line to the last point passed, and puts the marker and camera at the
  // interpolated position. Returns the ride time shown (epoch ms).
  const renderVideoTime = () => {
    const rideTime = rideTimeAtVideoTime(videoTime, state.syncPoints);
    clockStore.set({ videoTime, rideTime });
    const { index, lngLat } = positionAtTime(state.timestamps, state.coords, rideTime);
    layer.drawTo(index);
    if (index !== state.position) {
      update({ position: index, longLat: state.coords[index] });
    }
    moveMarker(lngLat);
    followCamera(getMap(), lngLat, state);
    return rideTime;
  };

  const startRealTime = () => {
    // Resume from the exact moment we paused, unless the map moved since.
    videoTime = syncedVideoTime();
    if (videoTime >= videoEndTime(state.syncPoints, rideEnd())) {
      // Pressing Play at the end starts again from video 0:00
      videoTime = 0;
    }
    let lastFrame = performance.now();
    const tick = (now) => {
      videoTime += Math.max(0, now - lastFrame) / 1000;
      lastFrame = now;
      renderVideoTime();
      // Sync points can change during playback, so check the end every frame
      if (videoTime >= videoEndTime(state.syncPoints, rideEnd())) {
        finish();
        return;
      }
      animation = requestAnimationFrame(tick);
    };
    mode = 'realtime';
    animation = requestAnimationFrame(tick);
  };

  // Step playback: moves on one point per frame. `position` is always the
  // point on screen, as in real-time mode.
  const startSteps = () => {
    const last = state.coords.length - 1;
    if (state.position >= last) {
      // Pressing Play at the end starts again from the first point
      update({ position: 0, longLat: showPoint(0) });
    }
    const tick = () => {
      const next = state.position + 1;
      update({ position: next, longLat: showPoint(next) });
      if (next >= last) {
        finish();
        return;
      }
      animation = requestAnimationFrame(tick);
    };
    mode = 'steps';
    animation = requestAnimationFrame(tick);
  };

  const start = () => {
    stopLoop();
    if (!hasRoute()) {
      update({ paused: true });
      return;
    }
    update({ paused: false });
    if (state.realTime && canSync()) {
      startRealTime();
    } else {
      startSteps();
    }
  };

  const stop = () => {
    if (state.paused) return;
    const wasRealTime = mode === 'realtime';
    finish();
    // In real-time mode the marker is already at the interpolated position
    if (!hasRoute() || wasRealTime) return;
    const lngLat = state.coords[state.position];
    moveMarker(lngLat);
    easeCamera(getMap(), lngLat, state);
  };

  const togglePause = () => (state.paused ? start() : stop());

  const restart = () => {
    // Reset before starting. Real-time mode restarts at video 0:00, which may
    // be before or after the first point, depending on the sync points.
    stopLoop();
    update({ position: 0 });
    layer.drawTo(0);
    if (state.realTime && canSync()) {
      videoTime = 0;
      renderVideoTime();
    } else {
      videoTime = null;
    }
    start();
  };

  // Called by the slider once it has set `position`.
  const seek = () => {
    if (!hasRoute()) return;
    if (state.realTime && canSync()) {
      videoTime = videoTimeAtRideTime(state.timestamps[state.position], state.syncPoints);
      renderVideoTime();
    } else {
      update({ longLat: showPoint(state.position) });
    }
  };

  // Sets the time zone the ride clock is shown and typed in, and saves it
  // for this ride. Sync points are absolute times, so the map doesn't move.
  // Returns false for an unknown time zone.
  const setTimeZone = (timeZone) => {
    if (!isValidTimeZone(timeZone)) return false;
    update({ timeZone });
    if (state.timestamps.length > 1) saveTimeZone(state.timestamps, timeZone);
    return true;
  };

  const seekVideoTime = (seconds) => {
    if (!canSync() || !Number.isFinite(seconds)) return;
    videoTime = seconds;
    renderVideoTime();
  };

  // Replaces the sync points. By default the video time stays where it is and
  // the map moves to match, so you can hold a frame of the footage still and
  // nudge the map until it lines up. Pass `jumpTo` (video seconds) to show a
  // particular moment instead, e.g. a newly added cut.
  // Returns false if the points are invalid.
  const setSyncPoints = (points, jumpTo = null) => {
    const clean = normalizeSyncPoints(points);
    if (!canSync() || !clean) return false;
    videoTime = jumpTo ?? syncedVideoTime();
    update({ syncPoints: clean });
    saveSyncPoints(state.timestamps, clean);
    if (state.realTime) renderVideoTime();
    return true;
  };

  // Eases the camera to a new zoom and/or pitch, centred on the marker.
  const setView = (view) => {
    update(view);
    easeCamera(getMap(), layer.markerPosition(), state);
  };

  const zoomBy = (delta) => setView({ zoom: state.zoom + delta });

  // Back to the view a route starts with in the current mode
  const resetView = () => setView(defaultView(state.realTime));

  const toggleRealTime = (value) => {
    setView({ realTime: value, ...defaultView(value) });
    if (!state.paused && animation !== null) {
      // Restart in the new mode (store updates apply synchronously)
      start();
    } else if (value && canSync()) {
      // Paused: show the video time for where the map is now
      videoTime = syncedVideoTime();
      renderVideoTime();
    }
  };

  // Reads a route file and starts playing it from the beginning, replacing
  // any route already loaded: playback, camera, clock and sync points all
  // reset. A GPX file gives its track; a GoPro video (.MP4/.LRV) gives the GPS
  // track the camera recorded. Throws an Error with a message for the user if
  // the file can't be used, leaving the current route as it was.
  const loadFile = async (file) => {
    const route = isGoproVideo(file.name)
      ? await readGoproRoute(file)
      : parseGpx(await file.text());
    if (route.points.length === 0) {
      throw new Error('no track points found');
    }
    if (route.droppedPoints > 0) {
      console.warn(`Dropped ${route.droppedPoints} points with no usable time or GPS fix`);
    }

    finish();
    videoTime = null;
    clockStore.set({ videoTime: null, rideTime: null });
    const coords = route.points.map((p) => [p.lon, p.lat]);
    const timestamps = route.hasTimes ? route.points.map((p) => p.time) : [];
    update({
      loadId: state.loadId + 1,
      name: route.name || file.name,
      coords,
      timestamps,
      elevations: route.points.map((p) => p.ele),
      speeds: pointSpeeds(route.points),
      position: 0,
      longLat: coords[0],
      realTime: route.hasTimes,
      ...defaultView(route.hasTimes),
      // Reuse sync points saved for this ride, else start video 0:00 at the ride start
      syncPoints: route.hasTimes
        ? loadSyncPoints(timestamps) || defaultSyncPoints(timestamps[0])
        : [],
      // The ride's saved time zone, else the browser's
      timeZone: (route.hasTimes && loadTimeZone(timestamps)) || browserTimeZone(),
    });
    layer.setRoute(coords);
    resetCamera(getMap(), coords[0], state);
    // The terrain under the new start may not have loaded yet; MapView's
    // 'idle' event calls refreshTerrain once it has.
    refreshTerrain();
    start();
  };

  return {
    loadFile,
    refreshTerrain,
    togglePause,
    stop,
    restart,
    seek,
    seekVideoTime,
    setSyncPoints,
    setTimeZone,
    setView,
    resetView,
    zoomBy,
    toggleRealTime,
  };
};
