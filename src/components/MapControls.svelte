<script>
  import { Button, Checkbox, FileUploaderButton } from 'carbon-components-svelte';
  import PlayFilledAlt from 'carbon-icons-svelte/lib/PlayFilledAlt.svelte';
  import PauseFilled from 'carbon-icons-svelte/lib/PauseFilled.svelte';
  import ZoomIn from 'carbon-icons-svelte/lib/ZoomIn.svelte';
  import ZoomOut from 'carbon-icons-svelte/lib/ZoomOut.svelte';
  import ZoomReset from 'carbon-icons-svelte/lib/ZoomReset.svelte';
  import SkipBack from 'carbon-icons-svelte/lib/SkipBack.svelte';
  import ZoomOutArea from 'carbon-icons-svelte/lib/ZoomOutArea.svelte';
  import { routeStore } from '../stores/routeStore.js';

  let paused;
  let files;
  let realTime;

  routeStore.subscribe(state => {
    paused = state.paused;
    files = state.files;
    realTime = state.realTime;
  });

  export let togglePause;
  export let zoomIn;
  export let zoomOut;
  export let restart;
  export let showDetail;
  export let showOverview;
  export let uploadFile;
  export let toggleRealTime;
</script>

<div class="row">
  {#if paused}
    <Button size="field" icon={PlayFilledAlt} on:click={togglePause}>Play</Button>
  {:else}
    <Button size="field" icon={PauseFilled} on:click={togglePause}>Pause</Button>
  {/if}
  <Button size="field" kind="secondary" icon={SkipBack} on:click={restart}>Restart</Button>
  <FileUploaderButton
    size="field"
    kind="tertiary"
    labelText="Load GPX"
    disableLabelChanges
    accept={['.gpx']}
    {files}
    on:change={uploadFile}
  />
</div>

<div class="row camera">
  <span class="camera-label">Camera</span>
  <Button size="field" kind="ghost" icon={ZoomIn} iconDescription="Zoom in" on:click={zoomIn} />
  <Button size="field" kind="ghost" icon={ZoomOut} iconDescription="Zoom out" on:click={zoomOut} />
  <Button size="field" kind="ghost" icon={ZoomReset} iconDescription="Reset zoom" on:click={showDetail} />
  <Button size="field" kind="ghost" icon={ZoomOutArea} iconDescription="Show overview" on:click={showOverview} />
  <div class="realtime">
    <Checkbox bind:checked={realTime} labelText="Real-time" on:change={() => toggleRealTime(realTime)} />
  </div>
</div>

<style>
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
