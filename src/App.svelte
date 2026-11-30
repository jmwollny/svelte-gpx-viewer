<script>
  import 'carbon-components-svelte/css/all.css';
  import { routeStore } from './stores/routeStore.js';
  import { createPlayer } from './lib/player.js';
  import MapControls from './components/MapControls.svelte';
  import MapView from './components/MapView.svelte';
  import PanelSection from './components/PanelSection.svelte';
  import ProgressInfo from './components/ProgressInfo.svelte';
  import RouteSlider from './components/RouteSlider.svelte';
  import VideoSync from './components/VideoSync.svelte';

  let theme = 'white'; // "white" | "g10" | "g80" | "g90" | "g100"

  $: document.documentElement.setAttribute('theme', theme);

  let map; // set by MapView once it has created the map
  const player = createPlayer(() => map);
</script>

<div id="main">
  <div class="left-panel">
    <h1 class="title">{$routeStore.name || 'GPX route viewer'}</h1>
    <PanelSection title="Playback">
      <MapControls {player} />
      <RouteSlider {player} />
    </PanelSection>
    <PanelSection title="Video sync">
      <!-- Rebuilt for each loaded file, so half-typed fields don't carry over -->
      {#key $routeStore.loadId}
        <VideoSync {player} />
      {/key}
    </PanelSection>
    <PanelSection title="Ride">
      <ProgressInfo />
    </PanelSection>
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

  .right-panel {
    flex: 1;
    min-width: 0;
    display: flex;
    justify-content: center;
    align-items: center;
  }
</style>
