<script>
  import { Button, NumberInput, TextInput } from 'carbon-components-svelte';
  import Time from 'carbon-icons-svelte/lib/Time.svelte';
  import { routeStore } from '../stores/routeStore.js';
  import { clockStore } from '../stores/clockStore.js';
  import {
    clockTimeNearRide,
    formatClock,
    formatTimecode,
    parseTimecode,
  } from '../lib/timecode.js';

  export let setSync;
  export let setVideoStartHere;
  export let seekVideoTime;

  // Primitive copies of store values: Svelte only re-runs the reactive
  // statements below when these actually change, not on every store update,
  // so typing in a field is not overwritten by playback.
  $: timestamps = $routeStore.timestamps;
  $: rideStart = timestamps[0];
  $: rideEnd = timestamps[timestamps.length - 1];
  $: hasTimes = timestamps.length > 1;
  $: enabled = hasTimes && $routeStore.realTime;
  $: syncOffset = $routeStore.syncOffset;
  $: playbackRate = $routeStore.playbackRate;
  $: videoStartClock = hasTimes ? formatClock(rideStart + syncOffset * 1000) : '';

  // Editable fields, refreshed whenever the setting they show changes
  let offsetValue;
  let rateValue;
  let clockText;
  let gotoText = '';
  $: offsetValue = syncOffset;
  $: rateValue = playbackRate;
  $: clockText = videoStartClock;

  let clockInvalid = false;
  let gotoInvalid = false;

  const applyClock = () => {
    const t = clockTimeNearRide(clockText, rideStart, rideEnd);
    clockInvalid = t === null;
    if (!clockInvalid) {
      setSync({ syncOffset: (t - rideStart) / 1000 });
    }
  };

  const applyGoto = () => {
    const seconds = parseTimecode(gotoText);
    gotoInvalid = seconds === null;
    if (!gotoInvalid) {
      seekVideoTime(seconds);
    }
  };

  const onKey = (apply) => (e) => {
    if (e.key === 'Enter') apply();
  };
</script>

<div class="clock" aria-live="off">
  <div>
    <span class="label">Video</span>
    <span class="value timecode">{enabled ? formatTimecode($clockStore.videoTime) : '–'}</span>
  </div>
  <div>
    <span class="label">Ride clock</span>
    <span class="value">{enabled ? formatClock($clockStore.rideTime) : '–'}</span>
  </div>
</div>

{#if !hasTimes}
  <p class="hint">Load a GPX file with timestamps to sync it to a video.</p>
{:else if !$routeStore.realTime}
  <p class="hint">Turn on Real-time to sync the map to video time.</p>
{/if}

<div class="fields">
  <TextInput
    size="sm"
    labelText="Video 0:00 is at (ride clock)"
    placeholder="10:41:05"
    helperText="From the GoPro clip's start time"
    disabled={!enabled}
    invalid={clockInvalid}
    invalidText="Use HH:MM or HH:MM:SS"
    bind:value={clockText}
    on:change={applyClock}
    on:keydown={onKey(applyClock)}
  />
  <NumberInput
    size="sm"
    label="Offset from ride start (s)"
    helperText="Nudge to line up"
    step={1}
    disabled={!enabled}
    bind:value={offsetValue}
    on:change={(e) => setSync({ syncOffset: e.detail })}
  />
  <NumberInput
    size="sm"
    label="Playback rate (×)"
    helperText="2 = footage sped up 2×"
    step={0.25}
    min={0.25}
    disabled={!enabled}
    bind:value={rateValue}
    on:change={(e) => setSync({ playbackRate: e.detail })}
  />
  <TextInput
    size="sm"
    labelText="Go to video time"
    placeholder="0:12:34"
    helperText="Press Enter to jump"
    disabled={!enabled}
    invalid={gotoInvalid}
    invalidText="Use H:MM:SS, MM:SS or seconds"
    bind:value={gotoText}
    on:change={applyGoto}
    on:keydown={onKey(applyGoto)}
  />
</div>

<Button
  size="small"
  kind="tertiary"
  icon={Time}
  disabled={!enabled}
  on:click={setVideoStartHere}
>
  Video starts here
</Button>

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
  .hint {
    font-size: 0.875rem;
    color: var(--cds-text-02, #525252);
    margin-bottom: 1rem;
  }
  .fields {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
    gap: 1rem;
    margin-bottom: 1rem;
  }
</style>
