<script>
  import { Button } from 'carbon-components-svelte';

  export let player;
  /** Sync points, sorted by video time */
  export let points;
  /** Index of the point in force now, or -1 */
  export let active;
  export let enabled;

  const steps = [-1, -0.1, 0.1, 1];
  const label = (s) => `${s > 0 ? '+' : '−'}${Math.abs(s)} s`;

  // Shifts the ride time of the sync point on screen. + moves the map later.
  const nudge = (seconds) => {
    if (active < 0) return;
    player.setSyncPoints(
      points.map((p, i) => (i === active ? { ...p, rideTime: p.rideTime + seconds * 1000 } : p))
    );
  };
</script>

<div class="nudge">
  <span class="label">
    Nudge {active >= 0 ? `point ${active + 1}` : 'current point'} (+ moves the map later)
  </span>
  <div class="buttons">
    {#each steps as s}
      <Button size="small" kind="secondary" disabled={!enabled} on:click={() => nudge(s)}>
        {label(s)}
      </Button>
    {/each}
  </div>
</div>

<style>
  .nudge {
    margin-top: 0.75rem;
  }
  .label {
    display: block;
    font-size: 0.75rem;
    color: var(--cds-text-02, #525252);
  }
  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
    margin-top: 0.25rem;
  }
</style>
