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
import { settingsStore } from '../stores/settingsStore.js';
import { parseGpx } from './gpx.js';
import { isGoproVideo, mergeGoproRoutes, readGoproRoute, readGoproSync } from './gopro.js';
import { buildPlaylist, clipAt, playlistSyncPoints } from './playlist.js';
import { formatClock } from './timecode.js';
import { indexAtTime, positionAtTime, skipStop } from './timeline.js';
import { pointSpeeds } from './metrics.js';
import {
  defaultSyncPoints,
  normalizeSyncPoints,
  rideTimeAtVideoTime,
  syncPointsFromVideo,
  videoEndTime,
  videoTimeAtRideTime,
} from './sync.js';
import { loadSyncPoints, loadTimeZone, saveSyncPoints, saveTimeZone } from './syncStorage.js';
import { browserTimeZone, isValidTimeZone } from './timezone.js';
import { createRouteLayer } from './routeLayer.js';
import { STEP_DURATION, defaultView, easeCamera, followCamera, resetCamera } from './camera.js';

// A URL the page can play a local file from, without reading it into memory.
// Null where that isn't possible; the route still loads, just with no video.
const objectUrl = (file) => {
  try {
    return URL.createObjectURL(file);
  } catch {
    return null;
  }
};
const revokeObjectUrl = (url) => {
  try {
    URL.revokeObjectURL(url);
  } catch {
    // nothing to release
  }
};

/**
 * @param {() => import('mapbox-gl').Map | undefined} getMap the map, once MapView has created it
 */
export const createPlayer = (getMap) => {
  let state;
  routeStore.subscribe((s) => (state = s));
  let settings;
  settingsStore.subscribe((s) => (settings = s));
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

  // ---- Video clock ----------------------------------------------------------
  // When GoPro video is loaded and playing in the page, it is the clock: the
  // map follows it, and the player's actions (Play, Restart, the slider,
  // go-to-time, keyboard shortcuts) operate it. Several clips (the chapters
  // of a recording) play one after another as one timeline: `state.videos`
  // is the playlist (see playlist.js) and `videoTime` is the time on it.
  //
  // VideoPanel gives the player two stacked <video> elements. The visible
  // one (`videoEl`) plays the current clip while the hidden one (`standbyEl`)
  // loads the next, so when a clip ends the two swap and the next clip plays
  // at once, with no black frame while it loads. `state.videoSlot` says
  // which element is visible. With a single element, clips are loaded into
  // it one after another instead.

  let videoEl = null; // the visible <video>, playing the current clip
  let standbyEl = null; // the hidden <video>, preloading the next clip
  let slot = 0; // which of VideoPanel's two elements is visible
  let clipIndex = 0; // which clip of the playlist is in videoEl
  let standbyClip = null; // which clip standbyEl holds, if any
  let pendingClip = null; // { localTime, play } to apply once videoEl has loaded a clip
  const playlist = () => state.videos;
  const usingVideo = () => videoEl !== null && playlist().length > 0 && hasRoute() && canSync();

  // Shows the map at the video's current time
  const followVideo = () => {
    if (!usingVideo() || pendingClip) return;
    videoTime = (playlist()[clipIndex]?.offset ?? 0) + videoEl.currentTime;
    renderVideoTime();
  };

  const startVideoLoop = () => {
    stopLoop();
    const tick = () => {
      followVideo();
      if (!videoEl || videoEl.paused) {
        animation = null;
        mode = null;
        return;
      }
      animation = requestAnimationFrame(tick);
    };
    mode = 'video';
    animation = requestAnimationFrame(tick);
  };

  const onVideoStopped = () => {
    stopLoop();
    update({ paused: true });
    followVideo();
  };

  const playVideo = () => {
    const playing = videoEl.play();
    // Browsers may refuse to start playback; the video's own controls still work
    if (playing && typeof playing.catch === 'function') playing.catch(() => {});
  };

  // Starts loading the clip after the current one in the hidden element
  const preloadNext = () => {
    const next = clipIndex + 1;
    if (!standbyEl || next >= playlist().length) {
      standbyClip = null;
      return;
    }
    if (standbyClip === next) return;
    standbyClip = next;
    standbyEl.src = playlist()[next].url;
  };

  // Puts clip `index` in the visible element, then (once it has loaded) moves
  // to `localTime` in it and plays if asked
  const loadClip = (index, localTime, play) => {
    clipIndex = index;
    update({ activeVideo: index });
    pendingClip = { localTime, play };
    videoEl.src = playlist()[index].url; // 'loadedmetadata' applies pendingClip
    preloadNext();
  };

  // Shows the clip the hidden element has preloaded: the elements swap, so it
  // plays straight away
  const swapToStandby = (localTime, play) => {
    const previous = videoEl;
    videoEl = standbyEl;
    standbyEl = previous;
    slot = 1 - slot;
    clipIndex = standbyClip;
    standbyClip = null;
    pendingClip = null;
    update({ activeVideo: clipIndex, videoSlot: slot });
    // Events from the now-hidden element are ignored, so pausing it is silent
    if (!previous.paused) previous.pause();
    if (videoEl.currentTime !== localTime) videoEl.currentTime = localTime;
    if (play) playVideo();
    followVideo();
    preloadNext();
  };

  // Shows clip `index` at `localTime`: from the hidden element if it has
  // that clip ready, else by loading it into the visible one
  const showClip = (index, localTime, play) => {
    if (standbyEl && standbyClip === index) swapToStandby(localTime, play);
    else loadClip(index, localTime, play);
  };

  const applyPendingClip = () => {
    if (!pendingClip) {
      followVideo();
      return;
    }
    const { localTime, play } = pendingClip;
    pendingClip = null;
    videoEl.currentTime = localTime;
    if (play) playVideo();
    followVideo();
  };

  const videoListeners = {
    play: () => {
      update({ paused: false });
      startVideoLoop();
    },
    // Switching clips mid-playback pauses the element briefly; ignore that
    pause: () => {
      if (!pendingClip?.play) onVideoStopped();
    },
    // At the end of a clip, carry on with the next one
    ended: () => {
      if (clipIndex < playlist().length - 1) showClip(clipIndex + 1, 0, true);
      else onVideoStopped();
    },
    seeked: followVideo,
    loadedmetadata: applyPendingClip,
  };
  // Only the visible element drives the player; the hidden one is preloading
  const guardedListeners = Object.fromEntries(
    Object.entries(videoListeners).map(([event, handler]) => [
      event,
      (e) => {
        if (e.target === videoEl) handler(e);
      },
    ])
  );

  // Moves the video (and so the map) to `seconds` on the playlist timeline,
  // switching clip if needed. Plays afterwards if `play`, else keeps the
  // current playing state.
  const seekVideoElement = (seconds, { play } = {}) => {
    const { index, localTime } = clipAt(playlist(), seconds);
    const keepPlaying = play ?? !videoEl.paused;
    // Show the map there straight away, rather than waiting for the video
    videoTime = playlist()[index].offset + localTime;
    renderVideoTime();
    if (index !== clipIndex) {
      showClip(index, localTime, keepPlaying);
    } else {
      videoEl.currentTime = localTime;
      if (play) playVideo();
    }
  };

  /**
   * Attaches VideoPanel's <video> elements to drive the map: [visible,
   * standby], or just one. Null detaches them (for example when the browser
   * can't play the video), and the map goes back to its own clock.
   * @param {HTMLVideoElement[] | null} elements
   */
  const setVideoElements = (elements) => {
    const list = (elements ?? []).filter(Boolean).slice(0, 2);
    const current = [videoEl, standbyEl].filter(Boolean);
    if (list.length === current.length && list.every((el) => current.includes(el))) return;
    for (const el of current) {
      for (const [event, handler] of Object.entries(guardedListeners)) {
        el.removeEventListener(event, handler);
      }
    }
    if (current.length) {
      pendingClip = null;
      if (mode === 'video') finish();
    }
    [videoEl = null, standbyEl = null] = list;
    slot = 0;
    standbyClip = null;
    if (!videoEl) return;
    for (const el of list) {
      for (const [event, handler] of Object.entries(guardedListeners)) {
        el.addEventListener(event, handler);
      }
    }
    update({ paused: true, videoSlot: 0 });
    if (playlist().length) {
      // Start where the map is, in whichever clip that falls in
      const { index, localTime } = clipAt(playlist(), videoTime ?? 0);
      loadClip(index, localTime, false);
    }
  };

  /** One <video> element, or null to detach. See setVideoElements. */
  const setVideoElement = (element) => setVideoElements(element ? [element] : null);

  // Lets go of the loaded videos' object URLs
  const releaseVideos = () => {
    if (videoEl && !videoEl.paused) videoEl.pause();
    for (const video of state.videos) revokeObjectUrl(video.url);
    pendingClip = null;
    standbyClip = null;
    clipIndex = 0;
  };

  // Sync points for clips laid end to end, whether or not they can be played
  const clipSyncPoints = (clips) =>
    playlistSyncPoints(buildPlaylist(clips.map(({ file, ...clip }) => clip)));

  // Gives each clip an object URL and lays them out as a playlist. Empty if
  // the page can't make object URLs (the route still loads, with no video).
  const makePlaylist = (clips) => {
    const withUrls = clips.map(({ file, ...clip }) => ({ ...clip, url: objectUrl(file) }));
    if (withUrls.some((clip) => !clip.url)) return [];
    return buildPlaylist(withUrls);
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
      // Jump over stops if asked. Only on the map's own clock: a video
      // drives its own loop, and skipping would put the map out of step.
      if (settings.skipStops) {
        const rideTime = rideTimeAtVideoTime(videoTime, state.syncPoints);
        const resumed = skipStop(state.timestamps, rideTime);
        if (resumed !== rideTime) videoTime = videoTimeAtRideTime(resumed, state.syncPoints);
      }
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
    if (usingVideo()) {
      playVideo(); // its 'play' event starts the map following
      return;
    }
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
    if (usingVideo()) {
      videoEl.pause();
      return;
    }
    if (state.paused) return;
    const wasRealTime = mode === 'realtime';
    finish();
    // In real-time mode the marker is already at the interpolated position
    if (!hasRoute() || wasRealTime) return;
    const lngLat = state.coords[state.position];
    moveMarker(lngLat);
    easeCamera(getMap(), lngLat, state);
  };

  const togglePause = () => {
    if (usingVideo()) return videoEl.paused ? playVideo() : videoEl.pause();
    return state.paused ? start() : stop();
  };

  const restart = () => {
    if (usingVideo()) {
      seekVideoElement(0, { play: true });
      return;
    }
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
  // Moves to point `index` (default: the current position), as the slider does
  const seek = (index = state.position) => {
    if (!hasRoute()) return;
    const position = Math.min(Math.max(Math.round(index), 0), state.coords.length - 1);
    if (position !== state.position) update({ position, longLat: state.coords[position] });
    if (usingVideo()) {
      seekVideoElement(videoTimeAtRideTime(state.timestamps[state.position], state.syncPoints));
    } else if (state.realTime && canSync()) {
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
    if (usingVideo()) {
      seekVideoElement(seconds);
      return;
    }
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
    if (usingVideo()) {
      // The video is the clock: jump it, or keep it where it is
      if (jumpTo !== null) seekVideoElement(jumpTo);
      else videoTime = playlist()[clipIndex].offset + videoEl.currentTime;
    } else {
      videoTime = jumpTo ?? syncedVideoTime();
    }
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
    // A playing video is the clock, so real-time stays on
    if (!value && usingVideo()) return;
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

  // Runs `read` on each file in turn. With several files, a failure names
  // the file it came from.
  const readEach = async (files, read) => {
    const results = [];
    for (const file of files) {
      try {
        results.push(await read(file));
      } catch (err) {
        throw files.length > 1 ? new Error(`${file.name}: ${err.message}`) : err;
      }
    }
    return results;
  };

  // GoPro altitude (and a Karoo's barometric one) can be tens of metres out,
  // so loading video switches the elevation readout to map terrain. The
  // choice can still be changed back afterwards.
  const useTerrainElevation = () =>
    settingsStore.update((s) => ({ ...s, elevationSource: 'terrain' }));

  // After the playlist changes: put its first clip in the video element, and
  // show the map at the start of the video until it plays
  const cueVideos = () => {
    finish();
    if (videoEl && playlist().length) loadClip(0, 0, false);
    videoTime = 0;
    renderVideoTime();
  };

  // Reads a route and starts playing it from the beginning, replacing any
  // route already loaded: playback, camera, clock and sync points all reset.
  // Takes one GPX file, or one or more GoPro videos (.MP4/.LRV): their GPS
  // tracks are joined into the route, and the videos play one after another
  // beside the map. Throws an Error with a message for the user if the files
  // can't be used, leaving the current route as it was.
  const loadFile = async (fileOrFiles) => {
    const files = Array.from(fileOrFiles?.length !== undefined ? fileOrFiles : [fileOrFiles]);
    const videoFiles = files.filter((f) => isGoproVideo(f.name));
    const fromVideo = videoFiles.length > 0;
    if (files.length === 0) return;
    if (files.length > 1 && videoFiles.length !== files.length) {
      throw new Error('choose one GPX file, or one or more GoPro videos');
    }

    let route;
    let clips = [];
    if (fromVideo) {
      const routes = await readEach(files, readGoproRoute);
      route = mergeGoproRoutes(routes);
      clips = routes.map((r, i) => ({
        file: files[i],
        name: files[i].name,
        syncedBy: 'gps',
        duration: r.videoDuration,
        rideStart: syncPointsFromVideo(r.points)[0].rideTime,
      }));
    } else {
      route = parseGpx(await files[0].text());
    }
    if (route.points.length === 0) {
      throw new Error('no track points found');
    }
    if (route.droppedPoints > 0) {
      console.warn(`Dropped ${route.droppedPoints} points with no usable time or GPS fix`);
    }

    releaseVideos();
    const videos = makePlaylist(clips);
    finish();
    videoTime = null;
    clockStore.set({ videoTime: null, rideTime: null });
    const coords = route.points.map((p) => [p.lon, p.lat]);
    const timestamps = route.hasTimes ? route.points.map((p) => p.time) : [];
    update({
      loadId: state.loadId + 1,
      name: route.name || files[0].name,
      coords,
      timestamps,
      elevations: route.points.map((p) => p.ele),
      speeds: pointSpeeds(route.points),
      position: 0,
      longLat: coords[0],
      realTime: route.hasTimes,
      ...defaultView(route.hasTimes),
      // Reuse sync points saved for this ride. Otherwise GoPro clips are
      // synced to their own GPS, and a GPX ride starts video 0:00 at its start.
      syncPoints: route.hasTimes
        ? loadSyncPoints(timestamps) ||
          (fromVideo ? clipSyncPoints(clips) : defaultSyncPoints(timestamps[0]))
        : [],
      // The ride's saved time zone, else the browser's
      timeZone: (route.hasTimes && loadTimeZone(timestamps)) || browserTimeZone(),
      videos,
      activeVideo: 0,
    });
    layer.setRoute(coords);
    resetCamera(getMap(), coords[0], state);
    // The terrain under the new start may not have loaded yet; MapView's
    // 'idle' event calls refreshTerrain once it has.
    refreshTerrain();
    if (fromVideo) useTerrainElevation();
    if (videos.length) {
      cueVideos(); // wait for the video rather than play on the map's clock
    } else {
      start();
    }
  };

  // Adds GoPro clips to the ride already loaded (such as a Karoo GPX),
  // replacing any added before: the ride stays the route, and the clips play
  // one after another beside the map, driving it. Each clip is placed in time
  // by its own GPS (exact), or by the camera's clock read in the ride's time
  // zone if its GPS never got a fix. Throws an Error for the user if there is
  // no timed ride, a clip can't be read, or a clip wasn't recorded during
  // the ride. Returns how each clip was placed ('gps' or 'camera-clock').
  const attachVideo = async (fileOrFiles) => {
    const files = Array.from(fileOrFiles?.length !== undefined ? fileOrFiles : [fileOrFiles]);
    if (!hasRoute() || state.timestamps.length < 2) {
      throw new Error('load a ride with timestamps first');
    }
    const syncs = await readEach(files, (file) => readGoproSync(file, { timeZone: state.timeZone }));
    const clock = (ms) => formatClock(ms, { timeZone: state.timeZone });
    syncs.forEach((sync, i) => {
      const clipEnd = sync.rideStart + sync.duration * 1000;
      if (clipEnd < state.timestamps[0] || sync.rideStart > rideEnd()) {
        const which = files.length > 1 ? `${files[i].name}: ` : '';
        throw new Error(
          `${which}it was recorded ${clock(sync.rideStart)}–${clock(clipEnd)}, outside this ride ` +
            `(${clock(state.timestamps[0])}–${clock(rideEnd())})`
        );
      }
    });

    releaseVideos();
    const clips = syncs.map((sync, i) => ({
      file: files[i],
      name: files[i].name,
      syncedBy: sync.method,
      duration: sync.duration,
      rideStart: sync.rideStart,
    }));
    const videos = makePlaylist(clips);
    // Not saved with the ride's sync points: they come from the clips
    update({
      videos,
      activeVideo: 0,
      syncPoints: clipSyncPoints(clips),
      realTime: true,
      ...defaultView(true),
    });
    useTerrainElevation();
    cueVideos();
    return syncs.map((sync) => sync.method);
  };

  // Removes the videos; the route stays, back on its own sync points
  const detachVideos = () => {
    if (!state.videos.length) return;
    releaseVideos();
    update({
      videos: [],
      activeVideo: 0,
      syncPoints:
        loadSyncPoints(state.timestamps) || defaultSyncPoints(state.timestamps[0]),
    });
    finish();
    videoTime = 0;
    renderVideoTime();
  };

  return {
    loadFile,
    attachVideo,
    detachVideos,
    setVideoElement,
    setVideoElements,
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
