<script>
  import { Button, Checkbox, FileUploaderButton } from 'carbon-components-svelte';
  import PlayFilledAlt from 'carbon-icons-svelte/lib/PlayFilledAlt.svelte';
  import PauseFilled from 'carbon-icons-svelte/lib/PauseFilled.svelte';
  import ZoomIn from 'carbon-icons-svelte/lib/ZoomIn.svelte';
  import ZoomOut from 'carbon-icons-svelte/lib/ZoomOut.svelte';
  import ZoomReset from 'carbon-icons-svelte/lib/ZoomReset.svelte';
  import SkipBack from 'carbon-icons-svelte/lib/SkipBack.svelte';
  import ZoomOutArea from 'carbon-icons-svelte/lib/ZoomOutArea.svelte';
  import Maximize from 'carbon-icons-svelte/lib/Maximize.svelte';
  import { routeStore } from '../stores/routeStore.js';
  import { overlayStore } from '../stores/overlayStore.js';
  import { settingsStore } from '../stores/settingsStore.js';
  import { OVERVIEW } from '../lib/camera.js';

  export let player;

  let paused;
  let realTime;
  let loaded;
  let hasTimes;
  let hasVideo;
  let files = [];

  routeStore.subscribe(state => {
    paused = state.paused;
    realTime = state.realTime;
    loaded = state.coords.length > 0;
    hasTimes = state.timestamps.length > 1;
    hasVideo = state.videos.length > 0;
  });

  // A GPX file, or GoPro videos (.MP4 / .LRV, e.g. all the chapters of a
  // recording) to use the GPS they recorded
  let loading = false;
  const openFile = async (e) => {
    const chosen = e.detail;
    if (!chosen?.length) return;
    loading = true;
    try {
      await player.loadFile(chosen.length === 1 ? chosen[0] : chosen);
    } catch (err) {
      alert(`Could not load ${chosen.map((f) => f.name).join(', ')}: ${err.message}`);
    } finally {
      loading = false;
    }
  };
</script>

{#if !loaded}
  <p class="hint">Load a GPX file, or one or more GoPro videos, to start.</p>
{:else}
  <p class="hint">Overlay hides these controls so the map fills the window. Press O or Esc to leave it.</p>
{/if}

<div class="row">
  {#if paused}
    <Button size="field" icon={PlayFilledAlt} disabled={!loaded} on:click={player.togglePause}>Play</Button>
  {:else}
    <Button size="field" icon={PauseFilled} disabled={!loaded} on:click={player.togglePause}>Pause</Button>
  {/if}
  <Button size="field" kind="secondary" icon={SkipBack} disabled={!loaded} on:click={player.restart}>
    Restart
  </Button>
  <Button
    size="field"
    kind="secondary"
    icon={Maximize}
    disabled={!loaded}
    on:click={() => overlayStore.set(true)}
  >
    Overlay
  </Button>
  <FileUploaderButton
    size="field"
    kind={loaded ? 'tertiary' : 'primary'}
    labelText={loading ? 'Loading…' : 'Load GPX / GoPro'}
    disableLabelChanges
    disabled={loading}
    multiple
    accept={['.gpx', '.mp4', '.lrv']}
    {files}
    on:change={openFile}
  />
</div>

<div class="row camera">
  <span class="camera-label">Camera</span>
  <Button size="field" kind="ghost" icon={ZoomIn} iconDescription="Zoom in" disabled={!loaded} on:click={() => player.zoomBy(1)} />
  <Button size="field" kind="ghost" icon={ZoomOut} iconDescription="Zoom out" disabled={!loaded} on:click={() => player.zoomBy(-1)} />
  <Button size="field" kind="ghost" icon={ZoomReset} iconDescription="Reset zoom" disabled={!loaded} on:click={player.resetView} />
  <Button size="field" kind="ghost" icon={ZoomOutArea} iconDescription="Show overview" disabled={!loaded} on:click={() => player.setView(OVERVIEW)} />
  <div class="realtime">
    <!-- Real-time needs timestamps, so it is off for files without them. With a
         video loaded the video is the clock, so it stays on. -->
    <Checkbox
      bind:checked={realTime}
      labelText="Real-time"
      disabled={!hasTimes || hasVideo}
      on:change={() => player.toggleRealTime(realTime)}
    />
  </div>
</div>

<div class="row">
  <Checkbox
    bind:checked={$settingsStore.showStats}
    labelText="Show speed and elevation on the map"
    disabled={!loaded}
  />
</div>

<div class="row">
  <!-- Off while a video is loaded: skipping time would put the map out of step -->
  <Checkbox
    bind:checked={$settingsStore.skipStops}
    labelText="Skip stops of 30 s or more (Real-time, not for syncing to video)"
    disabled={!hasTimes || hasVideo}
  />
</div>

<style>
  .hint {
    font-size: 0.875rem;
    color: var(--cds-text-02, #525252);
    margin-bottom: 0.75rem;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    margin-bottom: 0.75rem;
  }
  .camera-label {
    font-size: 0.75rem;
    color: var(--cds-text-02, #525252);
    margin-right: 0.25rem;
  }
  .realtime {
    margin-left: auto;
  }
  .realtime :global(.bx--form-item) {
    margin: 0;
  }
</style>
