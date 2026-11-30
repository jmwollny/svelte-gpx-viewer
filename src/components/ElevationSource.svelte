<script>
  // Where the elevation readout comes from (see settingsStore).
  import { RadioButton, RadioButtonGroup } from 'carbon-components-svelte';
  import { settingsStore } from '../stores/settingsStore.js';
</script>

<div class="source">
  <RadioButtonGroup legendText="Elevation from" bind:selected={$settingsStore.elevationSource}>
    <RadioButton labelText="Map terrain" value="terrain" />
    <RadioButton labelText="GPS file" value="file" />
  </RadioButtonGroup>
  <p class="hint">
    {#if $settingsStore.elevationSource === 'terrain'}
      Ground height from the map's elevation model, so it doesn't drift.
    {:else}
      The heights recorded in the file. A barometric altimeter can drift by tens of metres with
      the weather.
    {/if}
  </p>
</div>

<style>
  .source {
    margin-top: 1rem;
  }
  .hint {
    font-size: 0.75rem;
    color: var(--cds-text-02, #525252);
    margin-top: 0.25rem;
  }
</style>
