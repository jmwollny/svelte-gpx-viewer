<script>
  import 'carbon-components-svelte/css/all.css';
  import { routeStore } from './stores/routeStore.js';
  import { overlayStore } from './stores/overlayStore.js';
  import { createPlayer } from './lib/player.js';
  import ElevationSource from './components/ElevationSource.svelte';
  import MapControls from './components/MapControls.svelte';
  import MapView from './components/MapView.svelte';
  import OverlayHint from './components/OverlayHint.svelte';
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
</script>

<Shortcuts {player} />
<OverlayHint />

<div id="main" class:overlay={$overlayStore}>
  <!-- Hidden rather than removed in overlay mode, so form fields keep their text -->
  <div class="left-panel" data-testid="controls">
    <h1 class="title">{$routeStore.name || 'GPX route viewer'}</h1>
    <PanelSection title="Playback">
      <MapControls {player} />
      <RouteSlider {player} />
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
  <div class="right-panel" class:with-video={$routeStore.videos.length > 0}>
    <!-- Hidden, not removed, in overlay mode: the video keeps driving the map -->
    <div class="video-slot" data-testid="video-slot">
      <VideoPanel {player} />
    </div>
    <div class="map-slot">
      <MapView bind:map fill={$overlayStore} wide={$routeStore.videos.length > 0}>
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
</style>
