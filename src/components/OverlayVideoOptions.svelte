<script>
  // How the GoPro video appears in overlay mode, for recording the map and
  // the footage together. Shown only while a video is loaded.
  import { Checkbox, Select, SelectItem } from 'carbon-components-svelte';
  import { routeStore } from '../stores/routeStore.js';
  import { settingsStore } from '../stores/settingsStore.js';

  $: hasVideo = $routeStore.videos.length > 0;
  $: hidden = $settingsStore.overlayVideo === 'off';
</script>

{#if hasVideo}
  <div class="row selects" data-testid="overlay-video-options">
    <Select size="sm" labelText="Video in overlay" bind:selected={$settingsStore.overlayVideo}>
      <SelectItem value="off" text="Off" />
      <SelectItem value="inset" text="In a corner of the map" />
      <SelectItem value="main" text="Fills the window, map in a corner" />
    </Select>
    <Select size="sm" labelText="Corner" bind:selected={$settingsStore.overlayCorner} disabled={hidden}>
      <SelectItem value="top-right" text="Top right" />
      <SelectItem value="top-left" text="Top left" />
      <SelectItem value="bottom-right" text="Bottom right" />
      <SelectItem value="bottom-left" text="Bottom left" />
    </Select>
    <Select size="sm" labelText="Size" bind:selected={$settingsStore.overlayVideoSize} disabled={hidden}>
      <SelectItem value="small" text="Small" />
      <SelectItem value="medium" text="Medium" />
      <SelectItem value="large" text="Large" />
    </Select>
  </div>
  <div class="row">
    <Checkbox bind:checked={$settingsStore.muteVideo} labelText="Mute the video's sound" />
  </div>
{/if}

<style>
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    margin-bottom: 0.75rem;
  }
  /* Clear of the slider above */
  .selects {
    margin-top: 1rem;
  }
  /* The three selects share one row, wrapping only in a narrow panel */
  .row > :global(.bx--form-item) {
    flex: 1 1 0;
    min-width: 8rem;
  }
</style>
