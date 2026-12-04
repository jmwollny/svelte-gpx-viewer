<script>
  // Current speed and elevation, laid over the map (and so in the
  // recording). Large, high-contrast text so it reads at video size.
  import { settingsStore } from '../stores/settingsStore.js';
  import { statsStore } from '../stores/statsStore.js';

  $: ({ speed, elevation } = $statsStore);
  $: visible = $settingsStore.showStats && (speed !== null || elevation !== null);
</script>

{#if visible}
  <div class="stats" data-testid="ride-stats">
    {#if speed !== null}
      <div class="stat">
        <span class="value">{(speed * 3.6).toFixed(1)}</span><span class="unit">km/h</span>
        <span class="label">Speed</span>
      </div>
    {/if}
    {#if elevation !== null}
      <div class="stat">
        <span class="value">{Math.round(elevation)}</span><span class="unit">m</span>
        <span class="label">Elevation</span>
      </div>
    {/if}
  </div>
{/if}

<style>
  .stats {
    position: absolute;
    left: 1rem;
    bottom: 2.5rem; /* clear of the Mapbox logo */
    z-index: 2;
    display: flex;
    gap: 1.25rem;
    padding: 0.5rem 1rem;
    border-radius: 6px;
    background: rgba(22, 22, 22, 0.72);
    color: #fff;
    pointer-events: none;
    font-variant-numeric: tabular-nums;
    /* Smaller when the map is a small box in a corner (see App.svelte) */
    zoom: var(--stats-scale, 1);
  }
  .stat {
    display: grid;
    grid-template-columns: auto auto;
    align-items: baseline;
    column-gap: 0.25rem;
  }
  .value {
    font-size: 2rem;
    font-weight: 600;
    line-height: 1.1;
  }
  .unit {
    font-size: 0.875rem;
  }
  .label {
    grid-column: 1 / -1;
    font-size: 0.6875rem;
    letter-spacing: 0.32px;
    text-transform: uppercase;
    opacity: 0.8;
  }
</style>
