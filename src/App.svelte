<script>
  import '../node_modules/mapbox-gl/dist/mapbox-gl.css';
  import { onMount } from 'svelte';
  import 'carbon-components-svelte/css/all.css';
  import { routeStore } from './stores/routeStore.js';
  import MapControls from './components/MapControls.svelte';
  import MapView from './components/MapView.svelte';
  import ProgressInfo from './components/ProgressInfo.svelte';
  import RouteSlider from './components/RouteSlider.svelte';
  import { parseGpx } from './lib/gpx.js';
  import { indexAtTime, positionAtTime } from './lib/timeline.js';
  import {
    defaultSyncPoints,
    normalizeSyncPoints,
    rideTimeAtVideoTime,
    videoEndTime,
    videoTimeAtRideTime,
  } from './lib/sync.js';
  import { clockStore } from './stores/clockStore.js';
  import VideoSync from './components/VideoSync.svelte';

  let theme = 'white'; // "white" | "g10" | "g80" | "g90" | "g100"

  $: document.documentElement.setAttribute('theme', theme);

  let map;
  let animation = null; // requestAnimationFrame handle
  let animationType = null; // 'steps' (one point per frame) or 'realtime'
  let videoTime = null; // seconds into the video shown by real-time playback
  let state;

  routeStore.subscribe(s => state = s);

  const stopLoop = () => {
    if (animation !== null) {
      cancelAnimationFrame(animation);
    }
    animation = null;
    animationType = null;
  };

  const routeCoordinates = () => state.trackpoints.features[0].geometry.coordinates[0];
  const routeInProgress = () => state.trackpointsInProgress.features[0].geometry.coordinates[0];

  const canSync = () => state.timestamps.length > 1 && state.syncPoints.length > 0;
  const sync = () => state.syncPoints;
  const rideEnd = () => state.timestamps[state.timestamps.length - 1];

  // Sync points are saved in the browser per ride, so a reload keeps them.
  const syncStorageKey = (timestamps) =>
    `gpx-viewer:sync:${timestamps[0]}:${timestamps.length}`;
  const loadSyncPoints = (timestamps) => {
    try {
      return normalizeSyncPoints(JSON.parse(localStorage.getItem(syncStorageKey(timestamps))));
    } catch {
      return null;
    }
  };
  const saveSyncPoints = () => {
    try {
      localStorage.setItem(syncStorageKey(state.timestamps), JSON.stringify(state.syncPoints));
    } catch {
      // Storage full or disabled: sync points last until the page is reloaded
    }
  };

  // Video time for what the map shows now. Worked out again from the point
  // index if the map was moved some other way (step playback, mode switch).
  const syncedVideoTime = () => {
    const ts = state.timestamps;
    if (videoTime === null || indexAtTime(ts, rideTimeAtVideoTime(videoTime, sync())) !== state.position) {
      return videoTimeAtRideTime(ts[state.position], sync());
    }
    return videoTime;
  };

  onMount(() => {
  });

  const getCoordinate = (index) => {
    if (!state.trackpoints || !state.trackpoints.features) {
      return null;
    }
    return state.trackpoints.features[0].geometry.coordinates[0][index];
  };
  const pointOnRoute = (index) => {
    return {
      type: 'Point',
      coordinates: getCoordinate(index),
    };
  };

  const updateRoute = () => {
    for (let i = 0; i < state.position; i++) {
      state.longLat = getCoordinate(i);
      state.trackpointsInProgress.features[0].geometry.coordinates[0].push(state.longLat);
    }
  };

  const panTo = () => {
    const pos = state.position;
    if (pos >= state.coordinateCount) {
      stopLoop();
      return;
    }
    state.longLat = getCoordinate(pos);
    const line = routeInProgress();
    if (line.length <= pos) {
      line.push(state.longLat);
    }

    map
      .getSource('route_in_progress')
      .setData(state.trackpointsInProgress.features[0]);
    map.getSource('point').setData(pointOnRoute(pos));
    if (pos + 1 < state.coordinateCount) {
      routeStore.update(s => ({ ...s, position: s.position + 1 }));
    }

    map.panTo(state.longLat, {
      speed: state.speed,
      curve: state.curve,
      pitch: state.pitch,
      zoom: state.zoom,
      easing(t) {
        return t;
      },
      duration: 200,
    });
  };

  // Draws the ride as it was at the current `videoTime`: extends the line to
  // the last point passed and moves the marker and camera to the interpolated
  // position. Returns the ride time shown (epoch ms).
  const renderVideoTime = () => {
    const rideTime = rideTimeAtVideoTime(videoTime, sync());
    clockStore.set({ videoTime, rideTime });
    const coords = routeCoordinates();
    const { index, lngLat } = positionAtTime(state.timestamps, coords, rideTime);
    const line = routeInProgress();
    if (line.length !== index + 1) {
      if (line.length > index + 1) {
        line.length = index + 1;
      }
      for (let i = line.length; i <= index; i++) {
        line.push(coords[i]);
      }
      map
        .getSource('route_in_progress')
        .setData(state.trackpointsInProgress.features[0]);
    }
    if (index !== state.position) {
      routeStore.update(s => ({ ...s, position: index, longLat: coords[index] }));
    }
    map.getSource('point').setData({ type: 'Point', coordinates: lngLat });
    map.jumpTo({ center: lngLat, zoom: state.zoom, pitch: state.pitch });
    return rideTime;
  };

  // Real-time playback: the video clock advances with wall-clock time. The
  // sync points turn it into a ride time, and the per-point timestamps decide
  // where the marker is.
  const startRealTime = () => {
    // Resume from the exact moment we paused, unless the map moved since.
    videoTime = syncedVideoTime();
    if (videoTime >= videoEndTime(sync(), rideEnd())) {
      // Pressing Play at the end starts again from video 0:00
      videoTime = 0;
    }
    let lastFrame = performance.now();
    const step = (now) => {
      videoTime += Math.max(0, now - lastFrame) / 1000;
      lastFrame = now;
      renderVideoTime();
      // Sync points can change during playback, so check the end every frame
      if (videoTime >= videoEndTime(sync(), rideEnd())) {
        stopLoop();
        routeStore.update(s => ({ ...s, paused: true }));
        return;
      }
      animation = requestAnimationFrame(step);
    };
    animationType = 'realtime';
    animation = requestAnimationFrame(step);
  };

  // Non-real-time playback: advance one point per frame.
  const startSteps = () => {
    const step = () => {
      const atEnd = state.position >= state.coordinateCount - 1;
      panTo();
      if (atEnd) {
        stopLoop();
        routeStore.update(s => ({ ...s, paused: true }));
        return;
      }
      animation = requestAnimationFrame(step);
    };
    animationType = 'steps';
    animation = requestAnimationFrame(step);
  };

  const start = () => {
    stopLoop();
    routeStore.update(s => ({ ...s, paused: false }));
    if (state.realTime && state.timestamps.length > 1) {
      startRealTime();
    } else {
      startSteps();
    }
  };

  const stop = () => {
    if (state.paused) {
      return;
    }
    const wasRealTime = animationType === 'realtime';
    stopLoop();
    if (!state.trackpoints || !state.coordinates || state.coordinates.length === 0) {
      routeStore.update(s => ({ ...s, paused: true }));
      return;
    }
    if (wasRealTime) {
      // The marker is already at the interpolated position; leave it there.
      routeStore.update(s => ({ ...s, paused: true }));
      return;
    }
    const pos = getCoordinate(state.position);
    if (!pos) {
      return;
    }
    map.getSource('point').setData(pointOnRoute(state.position));
    map.panTo(pos, {
      pitch: state.pitch,
      zoom: state.zoom,
      easing(t) {
        return t;
      },
      duration: state.duration,
    });
    routeStore.update(s => ({ ...s, paused: true }));
  };

  const toggleRealTime = (value) => {
    routeStore.update(s => ({ ...s, realTime: value, zoom: value ? 17 : 15 }));
    // Apply zoom change immediately if we have a map and coordinates
    if (map && state.coordinates && state.coordinates.length > 0) {
      const pos = getCoordinate(state.position);
      if (pos) {
        map.panTo(pos, {
          pitch: state.pitch,
          zoom: value ? 17 : 15,
          easing(t) {
            return t;
          },
          duration: state.duration,
        });
      }
    }
    if (!state.paused && animation !== null) {
      // Restart in the new mode (store updates apply synchronously)
      start();
    } else if (value && map && canSync()) {
      // Paused: show the video time for where the map is now
      videoTime = syncedVideoTime();
      renderVideoTime();
    }
  };

  const togglePause = (evt) => {
    if (!state.paused) {
      stop();
    } else {
      start();
    }
  };

  const zoomIn = () => {
    const pos = getCoordinate(state.position);
    routeStore.update(s => ({ ...s, zoom: s.zoom + 1 }));
    if (pos) {
      map.panTo(pos, {
        speed: state.speed,
        pitch: state.pitch,
        zoom: state.zoom,
        easing(t) {
          return t;
        },
        duration: state.duration,
      });
    }
  };
  const zoomOut = () => {
    const pos = getCoordinate(state.position);
    routeStore.update(s => ({ ...s, zoom: s.zoom - 1 }));
    if (pos) {
      map.panTo(pos, {
        pitch: state.pitch,
        zoom: state.zoom,
        easing(t) {
          return t;
        },
        duration: state.duration,
      });
    }
  };
  const clear = () => {
    // Start with empty route - updateRoute will rebuild it
    state.trackpointsInProgress.features[0].geometry.coordinates = [[]];
    map
      .getSource('route_in_progress')
      .setData(state.trackpointsInProgress.features[0]);
  };

  const restart = () => {
    // Reset before starting. Real-time mode restarts at video 0:00, which may
    // be before or after the first point, depending on the sync points.
    stopLoop();
    clear();
    routeStore.update(s => ({ ...s, position: 0 }));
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
    if (state.realTime && canSync()) {
      videoTime = videoTimeAtRideTime(state.timestamps[state.position], sync());
      renderVideoTime();
    } else {
      clear();
      updateRoute();
      panTo();
    }
  };

  // Replaces the sync points. By default the video time stays where it is and
  // the map moves to match, so you can hold a frame of the footage still and
  // nudge the map until it lines up. Pass `jumpTo` (video seconds) to show a
  // particular moment instead, e.g. a newly added cut.
  // Returns false if the points are invalid.
  const setSyncPoints = (points, jumpTo = null) => {
    const clean = normalizeSyncPoints(points);
    if (!canSync() || !clean) {
      return false;
    }
    videoTime = jumpTo ?? syncedVideoTime();
    routeStore.update(s => ({ ...s, syncPoints: clean }));
    saveSyncPoints();
    if (state.realTime) {
      renderVideoTime();
    }
    return true;
  };

  const seekVideoTime = (seconds) => {
    if (!canSync() || !Number.isFinite(seconds)) {
      return;
    }
    videoTime = seconds;
    renderVideoTime();
  };

  const showOverview = () => {
    const pos = getCoordinate(state.position);
    routeStore.update(s => ({ ...s, pitch: 0, zoom: 12 }));
    if (pos) {
      map.panTo(pos, {
        pitch: state.pitch,
        zoom: state.zoom,
        easing(t) {
          return t;
        },
        duration: state.duration,
      });
    }
  };
  const showDetail = () => {
    const pos = getCoordinate(state.position);
    routeStore.update(s => ({ ...s, pitch: 50, zoom: 15 }));
    if (pos) {
      map.panTo(pos, {
        speed: state.speed,
        pitch: state.pitch,
        zoom: state.zoom,
        easing(t) {
          return t;
        },
        duration: state.duration,
      });
    }
  };

  const fetchEmptyGeojson = async () => {
    const result = await fetch('./data/empty.geojson');
    const json = await result.json();
    json.features[0].geometry.coordinates.push([]);
    return json;
  };

  const uploadFile = async (e) => {
    const file = e.detail[0];
    if (!file) {
      return;
    }
    let route;
    try {
      route = parseGpx(await file.text());
    } catch (err) {
      alert(`Could not read ${file.name}: ${err.message}`);
      return;
    }
    if (route.points.length === 0) {
      alert(`No track points found in ${file.name}`);
      return;
    }
    if (route.droppedPoints > 0) {
      console.warn(`Dropped ${route.droppedPoints} points with a missing or out-of-order time`);
    }

    stop();
    videoTime = null;
    clockStore.set({ videoTime: null, rideTime: null });
    const trackpoints = await fetchEmptyGeojson();
    const trackpointsInProgress = await fetchEmptyGeojson();
    const coords = route.points.map(p => [p.lon, p.lat]);
    trackpoints.features[0].properties.name = route.name;
    trackpoints.features[0].geometry.coordinates[0] = coords;
    // Start by showing just the first coordinate
    trackpointsInProgress.features[0].geometry.coordinates[0] = [coords[0]];

    const timestamps = route.hasTimes ? route.points.map(p => p.time) : [];
    routeStore.update(s => ({
      ...s,
      position: 0,
      longLat: coords[0],
      coordinates: trackpoints.features[0].geometry.coordinates,
      coordinateCount: coords.length,
      trackpoints,
      trackpointsInProgress,
      timestamps,
      realTime: route.hasTimes,
      name: route.name || file.name,
      // Reuse sync points saved for this ride, else start video 0:00 at the ride start
      syncPoints: route.hasTimes
        ? loadSyncPoints(timestamps) || defaultSyncPoints(timestamps[0])
        : [],
    }));
    start();
  };
</script>

<div id="main">
  <div class="left-panel">
    <h1 class="title">{$routeStore.name || 'GPX route viewer'}</h1>
    <section>
      <h2>Playback</h2>
      <MapControls
        {togglePause}
        {zoomIn}
        {zoomOut}
        {restart}
        {showDetail}
        {showOverview}
        {uploadFile}
        {toggleRealTime}
      />
      <RouteSlider {stop} {seek} />
    </section>
    <section>
      <h2>Video sync</h2>
      <VideoSync {setSyncPoints} {seekVideoTime} />
    </section>
    <section>
      <h2>Ride</h2>
      <ProgressInfo />
    </section>
  </div>
  <div class="right-panel">
    <MapView bind:map />
  </div>
</div>

<style>
  #main {
    box-sizing: border-box;
    padding: 1.5rem;
    display: flex;
    gap: 1.5rem;
    height: 100vh;
  }

  .left-panel {
    flex: 0 1 34rem;
    min-width: 320px;
    display: flex;
    flex-direction: column;
    gap: 1rem;
    overflow-y: auto;
  }

  .title {
    font-size: 1.25rem;
    line-height: 1.4;
    overflow-wrap: anywhere;
  }

  section {
    background: var(--cds-ui-01, #f4f4f4);
    padding: 1rem;
  }

  h2 {
    font-size: 0.75rem;
    font-weight: 600;
    letter-spacing: 0.32px;
    text-transform: uppercase;
    color: var(--cds-text-02, #525252);
    margin-bottom: 0.75rem;
  }

  .right-panel {
    flex: 1;
    min-width: 0;
    display: flex;
    justify-content: center;
    align-items: center;
  }
</style>
