<script>
  import { clockStore } from '../../stores/clockStore.js';
  import { formatClock, formatTimecode } from '../../lib/timecode.js';
  import { timeZoneLabel } from '../../lib/timezone.js';

  /** Show the clock; otherwise dashes */
  export let enabled;
  /** Time zone the ride clock is shown in */
  export let timeZone;

  $: rideTime = $clockStore.rideTime;
</script>

<div class="clock">
  <div>
    <span class="label">Video</span>
    <span class="value">{enabled ? formatTimecode($clockStore.videoTime) : '–'}</span>
  </div>
  <div>
    <span class="label">
      Ride clock{enabled && rideTime !== null ? ` (${timeZoneLabel(rideTime, timeZone)})` : ''}
    </span>
    <span class="value">{enabled ? formatClock(rideTime, { timeZone }) : '–'}</span>
  </div>
</div>

<style>
  .clock {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1rem;
    margin-bottom: 1rem;
  }
  .label {
    display: block;
    font-size: 0.75rem;
    color: var(--cds-text-02, #525252);
  }
  .value {
    display: block;
    font-size: 1.5rem;
    font-variant-numeric: tabular-nums;
  }
</style>
