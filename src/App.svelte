<script>
  import 'carbon-components-svelte/css/all.css';
  import { routeStore } from './stores/routeStore.js';
  import { overlayStore } from './stores/overlayStore.js';
  import { OVERLAY_SIZES, settingsStore } from './stores/settingsStore.js';
  import { createPlayer } from './lib/player.js';
  import ElevationSource from './components/ElevationSource.svelte';
  import MapControls from './components/MapControls.svelte';
  import MapView from './components/MapView.svelte';
  import OverlayHint from './components/OverlayHint.svelte';
  import OverlayVideoOptions from './components/OverlayVideoOptions.svelte';
  import PanelSection from './components/PanelSection.svelte';
  import ProgressInfo from './components/ProgressInfo.svelte';
  import RideStats from './components/RideStats.svelte';
  import RouteSlider from './components/RouteSlider.svelte';
  import Shortcuts from './components/Shortcuts.svelte';
  import VideoPanel from './components/VideoPanel.svelte';
  import VideoSync from './components/VideoSync.svelte';

  let theme = 'white'; // "white" | "g10" | "g80" | "g90" | "g100"

  $: document.documentElement.setAttribute('theme', theme);

  let map; // set by MapView once it has created the map
  const player = createPlayer(() => map);

  // Terrain heights are only known once the map's tiles load, so re-read the
  // height under the marker whenever the map settles.
  $: if (map) map.on('idle', player.refreshTerrain);

  $: hasVideo = $routeStore.videos.length > 0;
  // How the video shows in overlay mode: 'off', 'inset' (video in a corner
  // of the map) or 'main' (video fills the window, map in a corner)
  $: overlayVideo = $overlayStore && hasVideo ? $settingsStore.overlayVideo : 'off';
  // The box in the corner, whichever of the two it holds: 16:9, a share of
  // the window's width, and in the chosen corner
  $: insetWidth = `${Math.round((OVERLAY_SIZES[$settingsStore.overlayVideoSize] ?? 0.33) * 100)}vw`;
  $: insetStyle = [
    `--inset-width: ${insetWidth}`,
    ...$settingsStore.overlayCorner.split('-').map((side) => `${side}: 1.5rem`),
  ].join('; ');
</script>

<Shortcuts {player} />
<OverlayHint />

<div
  id="main"
  class:overlay={$overlayStore}
  class:video-inset={overlayVideo === 'inset'}
  class:video-main={overlayVideo === 'main'}
>
  <!-- Hidden rather than removed in overlay mode, so form fields keep their text -->
  <div class="left-panel" data-testid="controls">
    <h1 class="title">{$routeStore.name || 'GPX route viewer'}</h1>
    <PanelSection title="Playback">
      <MapControls {player} />
      <RouteSlider {player} />
      <OverlayVideoOptions />
    </PanelSection>
    <PanelSection title="Ride">
      <ProgressInfo />
      <ElevationSource />
    </PanelSection>
    <PanelSection title="Video sync">
      <!-- Rebuilt for each loaded file, so half-typed fields don't carry over -->
      {#key $routeStore.loadId}
        <VideoSync {player} />
      {/key}
    </PanelSection>
  </div>
  <div class="right-panel" class:with-video={hasVideo}>
    <!-- Hidden, not removed, in overlay mode (unless it's asked for there):
         the video keeps driving the map -->
    <div
      class="video-slot"
      data-testid="video-slot"
      style={overlayVideo === 'inset' ? insetStyle : null}
    >
      <VideoPanel {player} controls={!$overlayStore} />
    </div>
    <div class="map-slot" data-testid="map-slot" style={overlayVideo === 'main' ? insetStyle : null}>
      <MapView bind:map fill={$overlayStore && overlayVideo !== 'main'} wide={hasVideo}>
        <RideStats />
      </MapView>
    </div>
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

  /*
    With a video, the video and the map are the same 16:9 box, one above the
    other. --media-width is the width of both: at most 640 px, and small
    enough for the two (plus the gap and the clip label) to fit the window.
  */
  .right-panel.with-video {
    --media-width: min(100%, 640px, calc((100vh - 7rem) * 8 / 9));
    justify-content: center;
  }

  .right-panel.with-video .map-slot {
    flex: 0 0 auto;
  }

  .right-panel {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1rem;
  }

  .video-slot {
    display: flex;
    justify-content: center;
    width: 100%;
  }

  .video-slot:empty {
    display: none;
  }

  .map-slot {
    flex: 1;
    min-height: 0;
    width: 100%;
  }

  /* Overlay mode: no controls or video, no padding, the map fills the window */
  #main.overlay {
    padding: 0;
    gap: 0;
  }
  #main.overlay .left-panel,
  #main.overlay .video-slot {
    display: none;
  }
  /* The clip label and any error message stay out of the recording */
  #main.overlay .video-slot :global(.clip),
  #main.overlay .video-slot :global(.error) {
    display: none;
  }

  /*
    Overlay mode with the video. One of the two fills the window and the
    other is a 16:9 box in a corner; App sets --inset-width and the corner's
    offsets on that box's slot (insetStyle).
  */
  #main.video-inset .video-slot,
  #main.video-main .map-slot {
    position: fixed;
    z-index: 5;
    width: var(--inset-width);
    height: auto;
    flex: none;
    --media-width: var(--inset-width);
  }
  #main.video-inset .video-slot {
    display: flex;
  }
  #main.video-main .map-slot {
    height: calc(var(--inset-width) * 9 / 16);
    --stats-scale: 0.7;
  }
  /* The video fills the window, as large as fits at 16:9, on black */
  #main.video-main .video-slot {
    display: flex;
    position: fixed;
    inset: 0;
    align-items: center;
    justify-content: center;
    background: #000;
    --media-width: min(100vw, calc(100vh * 16 / 9));
  }
  #main.video-main .video-slot :global(video) {
    border-radius: 0;
  }
</style>
