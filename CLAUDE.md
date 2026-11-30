# CLAUDE.md

GPX route viewer built with Svelte 3 + Mapbox GL JS v3 + Carbon Components. It animates a ride along a 3D terrain map. The main use is as a **video overlay for YouTube cycling videos** (filmed on a GoPro HERO9; rides recorded on a Hammerhead Karoo). The real-time mode is meant to keep the map in sync with the footage.

## Commands

- `npm run dev`: Rollup in watch mode, served by sirv at http://localhost:8080 with livereload
- `npm run build`: production bundle in `public/build/` (gitignored)
- `npm run start`: serve `public/` (run a build first)

There are no tests, linter or type checking set up in the repo. The `src/lib/` modules are plain ES modules and can be checked with ad-hoc Node scripts. `gpx.js` needs a `DOMParser` polyfill such as `@xmldom/xmldom` to run in Node.

## Architecture

- `src/App.svelte`: holds nearly all logic: file loading (`uploadFile`), playback (`start`/`stop`/`panTo`, `startRealTime`/`renderVideoTime`), seeking (`seek`, `seekVideoTime`), video sync (`setSyncPoints`, plus saving/loading sync points in `localStorage` per ride), camera presets, and the page layout. Functions are passed down to children as props.
- `src/lib/gpx.js`: `parseGpx(text)` reads all `trkpt` elements (or `rtept` as a fallback) by element name. It returns `{ name, points: [{lon, lat, ele, time, speed}], hasTimes, droppedPoints }`, with `time` in epoch ms. When `hasTimes` is true, every point has a time and the times never decrease.
- `src/lib/timeline.js`: `indexAtTime` (binary search), `positionAtTime` (interpolated `[lon, lat]`).
- `src/lib/sync.js`: video sync points `{ videoTime (s), rideTime (epoch ms), rate }`. Each point applies until the next one, so each cut in an edit is a new point; the first point also applies before its own video time, and the last never ends. Functions: `rideTimeAtVideoTime`, `videoTimeAtRideTime` (for a ride time that was cut out of the edit, it returns the nearest cut), `segmentAtVideoTime`, `videoEndTime`, `normalizeSyncPoints` (validate and sort; null if bad), `defaultSyncPoints`.
- `src/lib/timecode.js`: `formatTimecode` / `parseTimecode` (video time in seconds), `formatClock`, and `clockTimeNearRide` (local "HH:MM[:SS]" to epoch ms, picking the day nearest the ride). The `lib/` modules are pure functions with no DOM or Mapbox access; `gpx.js` is the exception, since it needs `DOMParser`.
- `src/stores/routeStore.js`: one `writable` store holding app state (position index, coordinates, timestamps, camera zoom/pitch, paused, realTime, route `name`, `syncPoints`).
- `src/stores/clockStore.js`: `{ videoTime, rideTime }`, set every frame during real-time playback. It is kept apart from `routeStore` so per-frame updates only re-render the timecode display.
- `src/components/MapView.svelte`: creates the Mapbox map and the terrain DEM, plus sources/layers `route_in_progress` (red line) and `point` (red dot). It binds `map` back up to App.
- `src/components/MapControls.svelte`: Play/Restart/Load GPX, icon-only camera buttons, real-time checkbox.
- `src/components/VideoSync.svelte`: video timecode and ride-clock readout, editable sync-point table (the row in force is highlighted), nudge buttons for that row, an add-sync-point form (with buttons to use the current video time or the map's position), and go-to-video-time. It copies the sync points through `JSON.stringify` so playback store updates don't overwrite fields being typed in. Its controls are disabled unless real-time mode is on and the file has timestamps.
- `src/components/ProgressInfo.svelte`: ride readout (point, lat/long, zoom, pitch, start/finish/elapsed).
- `src/components/RouteSlider.svelte`: scrubber. `on:input` pauses and `on:change` calls `seek()`.
- `src/models/Pan.js`, `src/models/Coord.d.ts`: currently unused.
- `public/data/`: sample Karoo rides (GPX 1.0 via GPS Visualizer: `ele`, `time`, `speed` per point, ~1 Hz) and `empty.geojson`, which is fetched at runtime as a blank FeatureCollection template.

## Conventions and gotchas

- The route is kept as a GeoJSON `MultiLineString`. Coordinates live at `trackpoints.features[0].geometry.coordinates[0]`, as `[lon, lat]`.
- `App.svelte` keeps a local `state` copy through `routeStore.subscribe` and **mutates nested objects in place** (e.g. pushing onto `trackpointsInProgress`). Top-level fields go through `routeStore.update`. Keep this in mind when changing state flow.
- There are two playback loops, both on `requestAnimationFrame`, tracked by `animation` / `animationType`. Always stop them through `stopLoop()`.
  - `'steps'`: advances one point per frame through `panTo()`.
  - `'realtime'`: the master clock is `videoTime` (seconds into the video), advanced by wall-clock time. Ride time comes from the sync points (`rideTimeAtVideoTime`). Playback stops at `videoEndTime`. Each frame looks up the position from per-point timestamps and draws the marker and camera at the interpolated point (`map.jumpTo`). The line is extended (or trimmed, after a seek backwards) and the store is updated only when the point index changes.
- `setSyncPoints(points, jumpTo)` keeps `videoTime` fixed and moves the map, unless `jumpTo` (video seconds) is given; adding a point jumps to it. Sync points are saved in `localStorage` under `gpx-viewer:sync:<first timestamp>:<point count>` and restored when the same ride is loaded. `syncedVideoTime()` works `videoTime` out again from `position` whenever the two disagree (after step playback or a mode switch).
- Clock times are browser-local; GPX times are UTC. They match as long as the browser's timezone is the one the ride was filmed in.
- `state.timestamps` (epoch ms) must be the same length as the coordinates. The parser guarantees this, so keep it true if you add other importers.
- `ele` and `speed` are parsed but not yet shown anywhere.
- The Mapbox public token is hardcoded in `MapView.svelte`.
- `fit-geojson-converter` is a dependency but is not imported anywhere.
- Svelte 3 syntax (`export let`, `$:`, `on:event`). Not runes.
