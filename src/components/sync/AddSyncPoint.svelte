<script>
  import { Button, NumberInput, TextInput } from 'carbon-components-svelte';
  import Add from 'carbon-icons-svelte/lib/Add.svelte';
  import Location from 'carbon-icons-svelte/lib/Location.svelte';
  import Time from 'carbon-icons-svelte/lib/Time.svelte';
  import { clockStore } from '../../stores/clockStore.js';
  import { parseRate } from '../../lib/sync.js';
  import { formatClock, formatTimecode, parseTimecode } from '../../lib/timecode.js';
  import { onEnter } from '../../lib/events.js';

  export let player;
  /** Sync points, sorted by video time */
  export let points;
  /** Index of the point in force now, or -1 */
  export let active;
  export let enabled;
  /** Ride clock text to epoch ms, or null */
  export let parseRide;
  /** Time zone the ride clock is shown in */
  export let timeZone;

  let video = '';
  let ride = '';
  let rate = 1;
  let invalid = {};

  const useVideoNow = () => {
    video = formatTimecode($clockStore.videoTime);
    rate = points[active]?.rate ?? 1;
  };
  const useMapPosition = () => {
    ride = formatClock($clockStore.rideTime, { tenths: true, timeZone });
  };

  const addPoint = () => {
    const videoTime = parseTimecode(video);
    const rideTime = parseRide(ride);
    const parsedRate = parseRate(rate);
    invalid = { video: videoTime === null, ride: rideTime === null, rate: parsedRate === null };
    if (videoTime === null || rideTime === null || parsedRate === null) return;
    // A point at the same video time replaces the old one
    const others = points.filter((p) => p.videoTime !== videoTime);
    if (player.setSyncPoints([...others, { videoTime, rideTime, rate: parsedRate }], videoTime)) {
      video = '';
      ride = '';
    }
  };
</script>

<div class="add">
  <div class="with-button">
    <TextInput
      size="sm"
      labelText="At video time"
      placeholder="0:05:12"
      disabled={!enabled}
      invalid={invalid.video}
      invalidText="Use H:MM:SS, MM:SS or seconds"
      bind:value={video}
      on:keydown={onEnter(addPoint)}
    />
    <Button
      size="small"
      kind="ghost"
      icon={Time}
      iconDescription="Use the current video time"
      disabled={!enabled}
      on:click={useVideoNow}
    />
  </div>
  <div class="with-button">
    <TextInput
      size="sm"
      labelText="Show ride clock"
      placeholder="12:03:40"
      disabled={!enabled}
      invalid={invalid.ride}
      invalidText="Use HH:MM or HH:MM:SS"
      bind:value={ride}
      on:keydown={onEnter(addPoint)}
    />
    <Button
      size="small"
      kind="ghost"
      icon={Location}
      iconDescription="Use the map's current position"
      disabled={!enabled}
      on:click={useMapPosition}
    />
  </div>
  <NumberInput
    size="sm"
    label="Rate ×"
    hideSteppers
    min={0.01}
    disabled={!enabled}
    invalid={invalid.rate}
    bind:value={rate}
  />
</div>
<Button size="small" kind="tertiary" icon={Add} disabled={!enabled} on:click={addPoint}>
  Add sync point
</Button>

<style>
  .add {
    display: grid;
    grid-template-columns: 1fr 1fr 6rem;
    gap: 0.75rem;
    align-items: start;
    margin-bottom: 0.75rem;
  }
  .with-button {
    display: flex;
    align-items: flex-end;
    gap: 0.25rem;
  }
  .with-button :global(.bx--form-item) {
    flex: 1;
    min-width: 0;
  }
</style>
