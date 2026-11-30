# CLAUDE.md

GPX route viewer built with Svelte 3 + Mapbox GL JS v3 + Carbon Components. It animates a ride along a 3D terrain map. The main use is as a **video overlay for YouTube cycling videos** (filmed on a GoPro HERO9; rides recorded on a Hammerhead Karoo). The real-time mode is meant to keep the map in sync with the footage.

## Commands

- `npm run dev`: Rollup in watch mode, served by sirv at http://localhost:8080 with livereload
- `npm run build`: production bundle in `public/build/` (gitignored)
- `npm run start`: serve `public/` (run a build first)

There are no tests, linter or type checking set up in the repo. The `src/lib/` modules are plain ES modules and can be checked with ad-hoc Node scripts. `gpx.js` needs a `DOMParser` polyfill such as `@xmldom/xmldom`. `player.js` can be driven with a fake map (`getSource().setData`, `panTo`, `jumpTo`) and stubbed `requestAnimationFrame` / `performance` / `localStorage`.

## Architecture

UI components call actions on a single `player` object (created in `App.svelte`, passed down as a prop) and read state from the stores. Logic lives in `src/lib/`.

**App and components**
- `src/App.svelte`: page layout only. It creates the player with `createPlayer(() => map)`, where `map` is bound from MapView. It wraps `VideoSync` in `{#key $routeStore.loadId}`, so the sync panel's form state is rebuilt for each loaded file.
- `src/components/MapView.svelte`: creates the Mapbox map and the terrain DEM, plus sources/layers `route_in_progress` (red line) and `point` (red dot).
- `src/components/MapControls.svelte`: Play/Pause, Restart, Load GPX (shows an alert if `player.loadGpxFile` throws), camera buttons, real-time checkbox. Everything except Load GPX is disabled until a route is loaded, and Real-time is disabled for files without timestamps.
- `src/components/RouteSlider.svelte`: scrubber. `on:input` calls `player.stop()`; `on:change` calls `player.seek()`. It is disabled until a route is loaded.
- `src/components/VideoSync.svelte`: container for the video sync panel. It works out `enabled` (timestamps present and real-time on), `points` and `active` (the point in force now), and passes them down. It copies the sync points through `JSON.stringify` so playback store updates don't overwrite fields being typed in the children.
- `src/components/sync/`: the parts of the sync panel.
  - `VideoClock`: video timecode and ride-clock readout.
  - `SyncPointTable`: editable rows, with the active row highlighted.
  - `SyncNudge`: ±1 s / ±0.1 s for the active point.
  - `AddSyncPoint`: the add form, with buttons to use the current video time or map position.
  - `GoToVideoTime`: jumps the video clock.
  Each gets `player`, plus whichever of `points`, `active`, `enabled` and `parseRide` it needs.
- `src/components/ProgressInfo.svelte`: ride readout (point, lat/long, zoom, pitch, start/finish/elapsed).
- `src/components/PanelSection.svelte`: titled grey panel section used by the layout.

**Logic (`src/lib/`)**
- `player.js`: `createPlayer(getMap)`, the playback engine. Its actions are `loadGpxFile`, `togglePause`, `stop`, `restart`, `seek`, `seekVideoTime`, `setSyncPoints`, `setView`, `zoomBy` and `toggleRealTime`. It owns the animation loop and `videoTime`, and it is the only module that writes to `routeStore` and `clockStore`. `loadGpxFile` resets everything for the new route: it stops the loop, clears the clock, sets `position`, zoom/pitch (`REALTIME_ZOOM` or `DEFAULT_ZOOM`, `DEFAULT_PITCH`), `realTime`, sync points (saved ones for that ride, else the default), redraws the line, resets the camera including rotation, and bumps `loadId`. If parsing fails it throws before touching anything.
- `routeLayer.js`: `createRouteLayer(getMap)` draws the ridden line (`drawTo(index)`, which extends or trims) and the marker (`setMarker`, `markerPosition`). It is a no-op until MapView's sources exist.
- `camera.js`: `easeCamera` (button presses, step playback), `followCamera` (`jumpTo`, every frame in real-time mode), `resetCamera` (new route; also clears bearing), and the presets `DEFAULT_ZOOM`, `REALTIME_ZOOM`, `DEFAULT_PITCH`, `OVERVIEW`, `DETAIL`.
- `events.js`: `onEnter(apply)` keydown helper.
- `gpx.js`: `parseGpx(text)` reads all `trkpt` elements (or `rtept` as a fallback) by element name. It returns `{ name, points: [{lon, lat, ele, time, speed}], hasTimes, droppedPoints }`, with `time` in epoch ms. When `hasTimes` is true, every point has a time and the times never decrease.
- `timeline.js`: `indexAtTime` (binary search) and `positionAtTime` (interpolated `[lon, lat]`).
- `sync.js`: video sync points `{ videoTime (s), rideTime (epoch ms), rate }`. Each point applies until the next one, so each cut in an edit is a new point. The first point also applies before its own video time, and the last never ends. Functions: `rideTimeAtVideoTime`, `videoTimeAtRideTime` (for a ride time cut out of the edit, it returns the nearest cut), `segmentAtVideoTime`, `videoEndTime`, `normalizeSyncPoints` (validates and sorts; null if bad), `defaultSyncPoints`, `parseRate`.
- `syncStorage.js`: `loadSyncPoints` / `saveSyncPoints` in `localStorage`, under `gpx-viewer:sync:<first timestamp>:<point count>`.
- `timecode.js`: `formatTimecode` / `parseTimecode` (video seconds), `formatClock`, and `clockTimeNearRide` (local "HH:MM[:SS]" to epoch ms, picking the day nearest the ride).
- Everything except `player.js`, `routeLayer.js`, `camera.js`, `syncStorage.js` and `events.js` is pure, with no DOM, Mapbox or storage access (`gpx.js` needs `DOMParser`).

**Stores**
- `src/stores/routeStore.js`: `loadId` (goes up on every load), `name`, `coords` (`[lon, lat]` per point), `timestamps`, `position`, `longLat`, `paused` (starts true), `realTime`, `zoom`, `pitch`, `syncPoints`. "A route is loaded" means `coords.length > 0`.
- `src/stores/clockStore.js`: `{ videoTime, rideTime }`, set every frame during real-time playback. It is kept apart from `routeStore` so per-frame updates only re-render the timecode display.

**Other**
- `src/models/Pan.js`, `src/models/Coord.d.ts`: unused, superseded by `camera.js`.
- `public/data/`: local sample Karoo rides (GPX 1.0 via GPS Visualizer: `ele`, `time`, `speed` per point, ~1 Hz). They are not committed, since they reveal where rides start.

## Conventions and gotchas

- `timestamps` must be the same length as `coords`. The parser guarantees this, so keep it true if you add other importers.
- There are two playback loops, both on `requestAnimationFrame`, inside `player.js`. Always stop them through `stopLoop()`.
  - `'steps'`: draws one point per frame. Here `position` is the next point to draw.
  - `'realtime'`: the master clock is `videoTime` (seconds into the video), advanced by frame time. Ride time comes from the sync points, and playback stops at `videoEndTime`. Each frame draws the marker and camera at the interpolated position. The line and the store are updated only when the point index changes.
- `setSyncPoints(points, jumpTo)` keeps `videoTime` fixed and moves the map, unless `jumpTo` (video seconds) is given; adding a point jumps to it. `syncedVideoTime()` works `videoTime` out again from `position` whenever the two disagree (after step playback, a slider seek or a mode switch).
- Clock times are browser-local; GPX times are UTC. They match as long as the browser's timezone is the one the ride was filmed in.
- `ele` and `speed` are parsed but not yet shown anywhere.
- The Mapbox public token is hardcoded in `MapView.svelte`.
- `fit-geojson-converter` is a dependency but is not imported anywhere.
- Svelte 3 syntax (`export let`, `$:`, `on:event`). Not runes.
