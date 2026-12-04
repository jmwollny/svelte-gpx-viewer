# CLAUDE.md

GPX route viewer: Svelte 3, Mapbox GL JS v3 and Carbon Components. It animates a ride along a 3D terrain map, as a **video overlay for YouTube cycling videos**. The rides are recorded on a Hammerhead Karoo and filmed on a GoPro HERO9. Real-time mode keeps the map in step with the edited footage through video sync points.

## Setup and commands

- First time: `npm install`, then copy `.env.example` to `.env` and set `MAPBOX_TOKEN`. `.env` is gitignored; `rollup.config.js` loads it and injects the token at build time.
- `npm run dev`: Rollup in watch mode, served at http://localhost:8080 with livereload
- `npm run build`: production bundle in `public/build/` (gitignored)
- `npm run start`: serve `public/` (build first)
- `npm test`: run the Vitest suite once; `npm run test:watch` re-runs on change; `npx vitest run <file>` runs one file

There is no linter or type checking.

## Rules

- When adding or changing code, add or update a test.
- Metric units only: km/h for speed, metres for elevation, km for distance. No imperial units or unit toggle.
- Never put real ride data in the repo or tests. GPX files and GoPro videos reveal where rides start. Tests use synthetic rides from `tests/helpers/gpx.js` and the public GoPro samples in `tests/fixtures/gopro/` (see its README for where they came from).
- `mp4box` is pinned to 0.5.x (the version `src/lib/gopro.js` was built and tested with; 1.x and 2.x are rewrites).
- Svelte 3 syntax (`export let`, `$:`, `on:event`), not runes. The test tooling is pinned to the last versions that support Svelte 3: Vitest 0.34, Vite 4, vite-plugin-svelte 2, Testing Library 4. Don't upgrade them without upgrading Svelte.

## Architecture

Components call actions on one `player` object, which `App.svelte` creates and passes down as a prop. They read state from the stores. Logic lives in `src/lib/`.

### Components (`src/components/`)

- `App.svelte` (in `src/`): layout only, with the panels in the order Playback (with `OverlayVideoOptions` under the slider), Ride, Video sync, and the map with `RideStats` over it. It creates the player with `createPlayer(() => map)`, where `map` is bound from MapView, and hooks the map's `idle` event to `player.refreshTerrain`.
  - It wraps `VideoSync` in `{#key $routeStore.loadId}`, so the sync panel's form state starts fresh for each loaded file.
  - The right panel stacks the video (`.video-slot`, only when a GoPro video is loaded) above the map (`.map-slot`). With a video, `.right-panel.with-video` sets `--media-width` (at most 640 px, and small enough for both to fit the window's height). The video and the map (MapView's `wide` prop) are then both 16:9 boxes of that width.
  - Overlay mode adds `.overlay` to `#main`. The controls and the video are hidden with CSS, not removed: typed text survives, and a playing video keeps driving the map. The map fills the window.
  - With a video and `settingsStore.overlayVideo` set, overlay mode shows it too. `.video-inset`: the map fills the window and the video slot is the box in a corner. `.video-main`: the video fills the window (16:9 on black) and the map slot is the box, with MapView's `fill` off and `--stats-scale: 0.7` to shrink RideStats. The box's slot gets `insetStyle`: `--inset-width` (`OVERLAY_SIZES` as `vw`) and the corner's offsets. The video's native controls and its clip label are hidden in overlay mode, so they aren't recorded.
- `MapView`: creates the Mapbox map, terrain, and the sources/layers `route_in_progress` (red line) and `point` (red dot).
  - The map sits in a `.frame` (`data-testid="map"`) that also holds the default slot, for things laid over the map. Keep the Mapbox container itself empty; Mapbox warns otherwise.
  - The frame is a square by default. `wide` makes it 16:9 at `--media-width`, to match a video above it; `fill` makes it fill the window (overlay mode, which takes precedence). The map is resized after either changes, and whenever the frame's size changes (a `ResizeObserver`, absent in jsdom), such as when it becomes the box in a corner.
  - Without a token it shows setup instructions instead.
- `RideStats`: current speed (km/h) and elevation (m) from `statsStore`, laid over the map through MapView's slot, so they appear in overlay recordings. Hidden when `settingsStore.showStats` is off or there is neither value. Scaled by `--stats-scale` (CSS `zoom`).
- `VideoPanel`: when `routeStore.videos` has clips, shows two stacked `<video>` elements with native controls (the `controls` prop; App turns them off in overlay mode), muted when `settingsStore.muteVideo` is on, and passes both to `player.setVideoElements([first, second])` (null when they go away). The visible one is `routeStore.videoSlot`; the other has `.standby` (`visibility: hidden`, so it keeps loading) while it preloads the next clip. The player, not the panel, sets `src`. With several clips it labels "Clip n of N: name". On a media error from either element (for example HEVC the browser can't decode) it explains, suggests `.LRV` previews, and detaches so the map plays on its own clock. The failure state is keyed on the joined clip URLs, not the `videos` array, which counts as changed on every store update.
- `ElevationSource`: radio buttons for `settingsStore.elevationSource` (Map terrain / GPS file), in the Ride panel.
- `MapControls`: Play/Pause, Restart, Overlay, Load GPX / GoPro (one `.gpx`, or one or more `.mp4`/`.lrv`; shows "Loading…" and blocks another load meanwhile; alerts if loading throws), camera buttons, Real-time checkbox, the checkbox for speed and elevation on the map, and "Skip stops" (needs timestamps; off while a video is loaded). Everything except Load GPX is disabled until a route is loaded. Real-time also needs timestamps, and is locked on while a video is loaded.
- `RouteSlider`: scrubber. `on:input` calls `player.stop()`; `on:change` calls `player.seek(index)`, but only when the value differs from `routeStore.position`. Carbon's Slider also fires `change` when playback moves it, and seeking on those would seek a playing video back to each GPS point's start (stuttering video and sound). The value is passed one way, not bound.
- `OverlayVideoOptions`: shown only while a video is loaded. Selects for `settingsStore.overlayVideo` (Off / In a corner of the map / Fills the window, map in a corner), `overlayCorner` and `overlayVideoSize` (disabled while Off), and a mute checkbox.
- `ProgressInfo`: point, lat/long, speed and elevation (from `statsStore`), start/finish/elapsed.
- `VideoSync`: container for the sync panel. It works out `enabled` (timestamps present and real-time on), `points` and `active` (the point in force now), and passes them down.
  - `sync/VideoClock`: timecode and ride-clock readout.
  - `sync/SyncPointTable`: editable rows, with the active row highlighted.
  - `sync/SyncNudge`: ±1 s / ±0.1 s for the active point.
  - `sync/AddSyncPoint`: add form, with buttons for the current video time and map position.
  - `sync/GoToVideoTime`: jumps the video clock.
  - `sync/AttachVideo`: "Add GoPro videos" / "Change GoPro videos" (multiple files, e.g. every chapter of a recording) calls `player.attachVideo`; "Remove videos" calls `player.detachVideos`. Alerts on failure.
  - `sync/TimeZonePicker`: searchable Carbon ComboBox for the ride clock's time zone. It needs an explicit `aria-label`, because Carbon 0.85 doesn't link `titleText` to the input.
- `Shortcuts`: window keydown handler; renders nothing. `OverlayHint`: shows the overlay shortcuts briefly on entering overlay mode, and again on each H press (`hintRequests`), then fades.
- `PanelSection`: titled grey panel section.

### Logic (`src/lib/`)

- `player.js`: `createPlayer(getMap)`, the playback engine. Actions: `loadFile`, `attachVideo`, `detachVideos`, `setVideoElements`, `setVideoElement`, `togglePause`, `stop`, `restart`, `seek(index)` (default: the current position), `seekVideoTime`, `setSyncPoints`, `setTimeZone`, `setView`, `resetView`, `zoomBy`, `toggleRealTime`, `refreshTerrain`. It owns the animation loop and `videoTime`, and it is the only writer of `routeStore`, `clockStore` and `terrainStore`. It also sets `settingsStore.elevationSource` to `'terrain'` when GoPro video loads successfully (`loadFile` with videos, or `attachVideo`), since GoPro and Karoo altitudes can be tens of metres out. Every marker move goes through `moveMarker`, which also re-reads the terrain height (`map.queryTerrainElevation(lngLat, { exaggerated: false })`, written only when it changes by 0.1 m or more).
- `routeLayer.js`: draws the ridden line (`drawTo(index)`, which extends or trims) and the marker. It is a no-op until MapView's sources exist.
- `camera.js`: `easeCamera` (buttons, step playback), `followCamera` (every frame in real-time mode), `resetCamera` (new route; clears rotation), `OVERVIEW`, and `defaultView(realTime)`. `defaultView` is the one starting view (zoom 17 in real-time mode, else 15; pitch 60), used on load, by Reset zoom (`player.resetView`) and when Real-time is switched. Keep those three in step through it.
- `gpx.js`: `parseGpx(text)` reads every `trkpt` (or `rtept` as a fallback) by element name. It returns `{ name, points: [{lon, lat, ele, time, speed}], hasTimes, droppedPoints }`. Times are epoch ms. When `hasTimes` is true, every point has a time and times never decrease.
- `gopro.js`: reads the GPS track GoPro cameras (HERO5+) record inside their videos, and returns a route in the same shape as `parseGpx`. Points also carry `videoTime` (seconds into the video), ready for driving the map from video playback. `readGoproRoute(file)` runs in two stages:
  - `extractGpmf(file)` reads only the top-level box headers, the `moov` index (GoPro writes it at the end of the file) and the `gpmd` telemetry samples, using `file.slice()`. That's about 3% of a small clip and far less of a 4 GB chapter; it never touches the video frames. It uses mp4box only to parse the index.
  - `gpmfToRoute` decodes with `gopro-telemetry` (`stream: ['GPS']`, so GPS5 up to HERO10 and GPS9 on HERO11+), then `gpsSamplesToPoints` drops samples without a fix (`minFix` 2), with poor precision (DOP×100 ≥ 500) or at 0,0, and averages the 10–18 Hz samples into 200 ms steps.
  - Errors with a user-facing message: "not an MP4 video", "no GoPro telemetry", "did not record GPS", and, when no route survives filtering, `noRouteMessage`: "the GPS never got a fix (0 of N readings)" or "only N of M GPS readings were usable".
  - `isGoproVideo(name)` (.mp4/.lrv) decides which reader `player.loadFile` uses. `readGoproRoute` also returns the clip's `videoDuration`.
  - `mergeGoproRoutes(routes)` joins several clips' routes (chapters) in time order, dropping overlapping points; it's named "<first> + N more".
  - `readGoproSync(file, { timeZone })` places a clip in time, for syncing it to another device's ride: `'gps'` from the clip's GPS (`syncPointsFromVideo`), or `'camera-clock'` if the GPS never got a fix. The fallback reads the camera's clock (local time stored as UTC) in `timeZone` with `cameraClockToEpoch`. It also returns the video's `duration` in seconds.
- `playlist.js`: several clips played one after another as one video timeline. `buildPlaylist(clips)` sorts by `rideStart` and gives each an `offset` (seconds on the combined timeline). `playlistDuration`, `clipAt(playlist, time)` gives `{ index, localTime }`, and `playlistSyncPoints` gives one sync point per clip (`{ videoTime: offset, rideTime: rideStart, rate: 1 }`), so the gaps between chapters are skipped like cuts.
- `metrics.js`: `distanceBetween` (metres) and `pointSpeeds` (m/s). Speed comes from the file's `<speed>` if present (GPX 1.0); otherwise it is worked out from distance over time, ±2 points.
- `timeline.js`: `indexAtTime` (binary search), `positionAtTime` (interpolated `[lon, lat]`), and `skipStop(times, t)`, which returns the next point's time when `t` falls in a gap of at least `STOP_GAP` (30 s).
- `sync.js`: sync points `{ videoTime (s), rideTime (epoch ms), rate }`.
  - Each point applies until the next one, so each cut in an edit is a new point. The first point also covers earlier video times, and the last never ends.
  - `rideTimeAtVideoTime` and `videoTimeAtRideTime`. The latter sends ride times that were cut out of the edit to the nearest cut.
  - `segmentAtVideoTime`, `videoEndTime`, `normalizeSyncPoints` (validates and sorts; null if bad), `defaultSyncPoints`, `parseRate`.
  - `syncPointsFromVideo(points)`: for a GoPro route, one point at video 0:00 with rate 1. The ride time comes from the median of each point's `time - videoTime`, measured from the GPS rather than guessed.
- `syncStorage.js`: per-ride settings in `localStorage`. Sync points are stored under `gpx-viewer:sync:<first timestamp>:<point count>` and the time zone under `gpx-viewer:tz:<same>`.
- `timecode.js`: `formatTimecode` / `parseTimecode` (video seconds), `formatClock(ms, { tenths, timeZone })`, and `clockTimeNearRide(text, rideStart, rideEnd, timeZone)` ("HH:MM[:SS]" in that zone to epoch ms, on the day nearest the ride). The time zone defaults to the browser's.
- `timezone.js`: Intl-based helpers: `browserTimeZone`, `isValidTimeZone`, `listTimeZones` (always includes UTC and the browser's zone), `zonedParts`, `zonedTimeToEpoch` (handles clock changes), and `timeZoneLabel` ("BST", "CEST"). Formatters are cached, since the clock is formatted every frame.
- `shortcuts.js`: `shortcutFor(event, { overlay })`. O toggles overlay; Esc, Space, R, V and H (exit, play/pause, restart, cycle the video layout, show the hint again) work only in overlay mode. `Shortcuts` ignores V without a video. Keys typed in fields, or pressed with Ctrl/Cmd/Alt, are ignored.
- `events.js`: `onEnter(apply)` keydown helper.
- `src/config.js`: `MAPBOX_TOKEN`, from `process.env`, replaced at build time.
- Pure (no DOM, Mapbox or storage): `gpx.js` (apart from needing `DOMParser`), `metrics.js`, `timeline.js`, `sync.js`, `timecode.js`, `timezone.js`.

### Stores (`src/stores/`)

- `routeStore`: `loadId`, `name`, `coords` (`[lon, lat]`), `timestamps`, `elevations`, `speeds`, `position`, `longLat`, `paused` (starts true), `realTime`, `zoom`, `pitch`, `syncPoints`, `timeZone` (the ride clock's IANA zone, saved per ride; defaults to the browser's), `videos` (the playlist of GoPro clips: `{ url, name, syncedBy: 'gps' | 'camera-clock', duration, rideStart, offset }`; empty for none), `activeVideo` (index of the clip in the visible element), `videoSlot` (which of VideoPanel's two elements is visible). A route is loaded when `coords.length > 0`. The per-point arrays are all the same length as `coords`, except `timestamps`, which is empty for untimed files.
- `clockStore`: `{ videoTime, rideTime }`, set every frame in real-time mode. It is separate so per-frame updates only re-render the clock.
- `overlayStore`: `true` in overlay mode. UI state, written by MapControls and Shortcuts. The same module has `hintRequests`, a counter Shortcuts bumps on H so OverlayHint shows again.
- `settingsStore`: display preferences `showStats`, `elevationSource` (`'terrain'` or `'file'`), `skipStops`, and for the video in overlay mode `overlayVideo` (`OVERLAY_VIDEO_LAYOUTS`: `'off'`, `'inset'`, `'main'`; `nextOverlayVideo` cycles them), `overlayCorner` (`OVERLAY_CORNERS`, default top right, clear of RideStats), `overlayVideoSize` (`OVERLAY_SIZES`: small, medium, large as a share of the window's width) and `muteVideo`. It is saved to `localStorage` under `gpx-viewer:settings` on every change and loaded (via `normalizeSettings`) when the module is imported. `initialSettings()` gives the defaults.
- `terrainStore`: `{ elevation }`, the ground height (m) under the marker from Mapbox's elevation model; null until the tiles there have loaded.
- `statsStore`: derived `{ speed, elevation }` for the marker, with elevation from the chosen source. Components read stats from here, not straight from `routeStore`.
- `initialRouteState()` and `initialClockState()` give the starting state, used by the tests.

## How playback works

- There are three loops, all on `requestAnimationFrame`. Stop them only through `stopLoop()` / `finish()`.
  - **Step** (no timestamps, or Real-time off): one point per frame.
  - **Real-time**: the master clock is `videoTime`, advanced by frame time. With `settingsStore.skipStops`, a ride time that lands in a stop jumps to where riding resumes (`skipStop`); the video loop never skips, since that would desync footage. The sync points turn it into a ride time; the marker and camera go to the interpolated position each frame. The line and the store update only when the point index changes. Playback stops at `videoEndTime`.
  - **Video** (GoPro clips in `state.videos`, with elements attached through `setVideoElements([visible, standby])`, or `setVideoElement(one)`): the video is the clock. `videoTime` is time on the playlist timeline: the current clip's `offset` plus the visible element's `currentTime`. Each frame renders it until the video pauses or ends.
    - The standby element preloads the next clip (`preloadNext`). When a clip ends, or a seek lands in the preloaded clip, `swapToStandby` swaps the two (`videoSlot`) and plays at once, with no black frame. The old element then preloads the clip after.
    - Other clips load into the visible element: `loadClip(index, localTime, play)` sets `src`, and the `loadedmetadata` handler seeks and plays (`pendingClip`; `followVideo` waits meanwhile, and the brief `pause` from changing `src` is ignored).
    - Only events from the visible element count (`guardedListeners`). The last clip's end ends playback.
    - While a video is attached (`usingVideo()`), `start`, `stop`, `togglePause`, `restart`, `seek`, `seekVideoTime` and `setSyncPoints` operate the video instead of the map's own clock, and Real-time can't be switched off.
- In all modes `position` is the point on screen. Pressing Play at the end starts again from the beginning.
- `setSyncPoints(points, jumpTo)` keeps `videoTime` fixed and moves the map (for nudging), unless `jumpTo` is given; adding a point jumps to it. `syncedVideoTime()` works `videoTime` out again from `position` after step playback, a slider seek or a mode switch.
- `loadFile(file | files)` takes one GPX file, or one or more GoPro videos (by extension, via `isGoproVideo`; mixing them throws). It resets everything: loop, clock, position, zoom/pitch, `realTime`, sync points (the ride's saved ones, else the default), line, camera (including rotation), and `loadId`. A file that fails to parse throws before anything changes; with several files, the error names the file. For GoPro videos it joins their GPS (`mergeGoproRoutes`), lays the clips out as a playlist with object URLs, syncs one point per clip, and waits paused at video 0:00 instead of starting its own clock. Old object URLs are revoked (`releaseVideos`).
- `attachVideo(file | files)` adds GoPro clips to the ride already loaded (needs timestamps), such as a Karoo GPX, replacing any added before. The ride stays the route. Each clip is placed by `readGoproSync` in the ride's time zone, giving one sync point per clip; these aren't saved. It throws, naming the clip, if a clip's time range doesn't overlap the ride, and returns each clip's method. `detachVideos()` removes them and goes back to the ride's saved or default sync points. The VideoSync panel warns about clips placed by `'camera-clock'`.

## Tests (`tests/`)

Vitest with jsdom and `@testing-library/svelte`, configured in `vitest.config.js`. Tests run in `Europe/London` (so clock tests cover BST), with a dummy `MAPBOX_TOKEN`.

- `tests/lib/`: unit tests. `player.test.js` and `player-reload.test.js` drive the real player with a fake map and a hand-cranked frame clock.
- `tests/components/`: component tests. Tests that render MapView or App mock `mapbox-gl`, since jsdom has no WebGL.
- `tests/helpers/`:
  - `gpx.js`: `makeRide` (with optional stops), `makeUntimedRide`, `gpxFile`.
  - `browser.js`: `createFakeMap`, `createFakeVideo` (an EventTarget firing `play`/`pause`/`seeked`/`ended` like a `<video>`; `advance(s)` moves the playhead without an event, `end()` ends it; setting `src` rewinds, pauses and fires `loadedmetadata`, or with `{ deferLoad: true }` waits for `finishLoading()`; `sources` lists every `src` set), and `installFrameClock` (stubs `requestAnimationFrame` and `performance.now`; advance with `frames(n, ms)`).
  - `ui.js`: `createFakePlayer`, `setLoadedRide`, `chooseFile`, `typeAndCommit`.
  - `files.js`: `fixtureFile` and `fileFromBytes` give File-like objects (`name`, `size`, `slice().arrayBuffer()`) that record every byte range read in `reads`.
- `tests/fixtures/gopro/`: a 3-second HERO8 clip (no GPS fix), a video with no telemetry, and raw HERO7 telemetry with a 3D fix. `player-gopro.test.js` mocks `readGoproRoute` to feed in the locked HERO7 data, since no fixture video has a fix. `player-video.test.js` uses a synthetic GoPro route (first fix 12 s in) and stubs `URL.createObjectURL`, which jsdom lacks. `player-chapters.test.js` covers two chapters with one element: rolling over, seeking across, slow loading, and attaching to a Karoo ride. `player-preload.test.js` covers three chapters with two elements: preloading, swapping, and ignoring the hidden element's events.
- `tests/setup.js` resets the stores and `localStorage` before each test, and restores mocks after. `localStorage` is cleared last, because resetting `settingsStore` saves it.
- `createFakeMap()` has `queryTerrainElevation`; set `map.terrain = ([lon, lat]) => metres` to give the ground a shape.
- To test loading saved settings, `vi.resetModules()` and import `settingsStore.js` again, since it reads `localStorage` on import.

## Gotchas

- **Svelte 3 reactivity:** binding to (`bind:value`) or mutating a variable set by a `$:` statement also marks that statement's inputs as changed, so it re-runs. For editable lists derived with `$:` (see `SyncPointTable`):
  - pass values one way;
  - read edits from `on:change` (`e.detail`);
  - keep extra UI state, such as invalid flags, in a separate variable.
- **Stale inputs in tests:** Carbon re-renders some inputs when `invalid` changes. Query a field again after an action instead of reusing the element.
- **Time zones:** GPX and sync-point times are absolute (UTC epoch ms); only display and typed clock times use `routeStore.timeZone`. Always pass `timeZone` to `formatClock` / `clockTimeNearRide` when showing or reading the ride clock, or they fall back to the browser's zone.
- **GoPro clocks and GPS:** the camera clock in the MP4 (`timing.start`, kept as the route's `cameraStart`) is local time labelled as UTC, and is often wrong or never set. Use GPS time (the points' `time`) for anything that matters. Before the GPS locks (which can take minutes on a HERO9), samples are junk, such as mid-ocean positions at 9,000 m; that's why fix filtering is on by default.
- **GPX elevation drifts:** Karoo `<ele>` values come from a barometric altimeter, which is offset by weather and calibration (one sample ride reads about 100 m high at the start and drifts 50 m). That's why the default elevation source is map terrain.
- **Mapbox token:** the token is public by design (`pk.`) but should be restricted to your URLs in the Mapbox dashboard. It was committed in early history, so rotate it if that matters.
