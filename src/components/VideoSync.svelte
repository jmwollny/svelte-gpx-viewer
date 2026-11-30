<script>
  import { Button, NumberInput, TextInput } from 'carbon-components-svelte';
  import Add from 'carbon-icons-svelte/lib/Add.svelte';
  import Location from 'carbon-icons-svelte/lib/Location.svelte';
  import Time from 'carbon-icons-svelte/lib/Time.svelte';
  import TrashCan from 'carbon-icons-svelte/lib/TrashCan.svelte';
  import { routeStore } from '../stores/routeStore.js';
  import { clockStore } from '../stores/clockStore.js';
  import { segmentAtVideoTime } from '../lib/sync.js';
  import {
    clockTimeNearRide,
    formatClock,
    formatTimecode,
    parseTimecode,
  } from '../lib/timecode.js';

  export let player;

  $: timestamps = $routeStore.timestamps;
  $: rideStart = timestamps[0];
  $: rideEnd = timestamps[timestamps.length - 1];
  $: hasTimes = timestamps.length > 1;
  $: enabled = hasTimes && $routeStore.realTime;

  // A string copy of the sync points. Svelte only re-runs statements that
  // depend on it when its content changes, not on every store update, so
  // playback doesn't overwrite what you are typing.
  $: pointsKey = JSON.stringify($routeStore.syncPoints);
  $: points = JSON.parse(pointsKey);

  // Editable text for each sync point, rebuilt whenever the points change
  const toRow = (p) => ({
    video: formatTimecode(p.videoTime),
    ride: formatClock(p.rideTime, true),
    rate: p.rate,
    invalid: {},
  });
  let rows = [];
  $: rows = points.map(toRow);

  // The sync point in force at the current video time
  $: active = enabled && points.length ? segmentAtVideoTime(points, $clockStore.videoTime ?? 0) : -1;

  const parseRide = (text) => clockTimeNearRide(text, rideStart, rideEnd);
  const parseRate = (value) => (value > 0 ? value : null);

  const updatePoint = (i, field) => {
    const row = rows[i];
    const parsed =
      field === 'video' ? parseTimecode(row.video)
      : field === 'ride' ? parseRide(row.ride)
      : parseRate(row.rate);
    row.invalid[field] = parsed === null;
    rows = rows;
    if (parsed === null) return;
    const key = field === 'video' ? 'videoTime' : field === 'ride' ? 'rideTime' : 'rate';
    player.setSyncPoints(points.map((p, j) => (j === i ? { ...p, [key]: parsed } : p)));
  };

  const removePoint = (i) => player.setSyncPoints(points.filter((_, j) => j !== i));

  // Shifts the ride time of the sync point on screen. + moves the map later.
  const nudge = (seconds) => {
    if (active < 0) return;
    player.setSyncPoints(
      points.map((p, i) => (i === active ? { ...p, rideTime: p.rideTime + seconds * 1000 } : p))
    );
  };

  // New sync point form
  let newVideo = '';
  let newRide = '';
  let newRate = 1;
  let newInvalid = {};

  const useVideoNow = () => {
    newVideo = formatTimecode($clockStore.videoTime);
    newRate = points[active]?.rate ?? 1;
  };
  const useMapPosition = () => {
    newRide = formatClock($clockStore.rideTime, true);
  };

  const addPoint = () => {
    const videoTime = parseTimecode(newVideo);
    const rideTime = parseRide(newRide);
    const rate = parseRate(newRate);
    newInvalid = { video: videoTime === null, ride: rideTime === null, rate: rate === null };
    if (videoTime === null || rideTime === null || rate === null) return;
    // A point at the same video time replaces the old one
    const others = points.filter((p) => p.videoTime !== videoTime);
    if (player.setSyncPoints([...others, { videoTime, rideTime, rate }], videoTime)) {
      newVideo = '';
      newRide = '';
    }
  };

  let gotoText = '';
  let gotoInvalid = false;
  const applyGoto = () => {
    const seconds = parseTimecode(gotoText);
    gotoInvalid = seconds === null;
    if (!gotoInvalid) {
      player.seekVideoTime(seconds);
    }
  };

  const onEnter = (apply) => (e) => {
    if (e.key === 'Enter') apply();
  };
</script>

<div class="clock">
  <div>
    <span class="label">Video</span>
    <span class="value">{enabled ? formatTimecode($clockStore.videoTime) : '–'}</span>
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
{:else}
  <p class="hint">
    Each sync point sets the ride clock shown at a video time, until the next point.
    Add one at each cut in your edit.
  </p>
{/if}

<h3>Sync points</h3>
<table>
  <thead>
    <tr>
      <th>Video</th>
      <th>Ride clock</th>
      <th>Rate ×</th>
      <th><span class="visually-hidden">Remove</span></th>
    </tr>
  </thead>
  <tbody>
    {#each rows as row, i}
      <tr class:active={i === active}>
        <td>
          <TextInput
            size="sm"
            hideLabel
            labelText="Video time of sync point {i + 1}"
            disabled={!enabled}
            invalid={row.invalid.video}
            invalidText="H:MM:SS"
            bind:value={row.video}
            on:change={() => updatePoint(i, 'video')}
          />
        </td>
        <td>
          <TextInput
            size="sm"
            hideLabel
            labelText="Ride clock of sync point {i + 1}"
            disabled={!enabled}
            invalid={row.invalid.ride}
            invalidText="HH:MM:SS"
            bind:value={row.ride}
            on:change={() => updatePoint(i, 'ride')}
          />
        </td>
        <td>
          <NumberInput
            size="sm"
            hideLabel
            hideSteppers
            label="Playback rate of sync point {i + 1}"
            min={0.01}
            disabled={!enabled}
            invalid={row.invalid.rate}
            bind:value={row.rate}
            on:change={() => updatePoint(i, 'rate')}
          />
        </td>
        <td>
          <Button
            size="small"
            kind="ghost"
            icon={TrashCan}
            iconDescription="Remove sync point {i + 1}"
            tooltipPosition="left"
            disabled={!enabled || rows.length === 1}
            on:click={() => removePoint(i)}
          />
        </td>
      </tr>
    {/each}
  </tbody>
</table>

<div class="nudge">
  <span class="label">
    Nudge {active >= 0 ? `point ${active + 1}` : 'current point'} (+ moves the map later)
  </span>
  <div class="buttons">
    <Button size="small" kind="secondary" disabled={!enabled} on:click={() => nudge(-1)}>−1 s</Button>
    <Button size="small" kind="secondary" disabled={!enabled} on:click={() => nudge(-0.1)}>−0.1 s</Button>
    <Button size="small" kind="secondary" disabled={!enabled} on:click={() => nudge(0.1)}>+0.1 s</Button>
    <Button size="small" kind="secondary" disabled={!enabled} on:click={() => nudge(1)}>+1 s</Button>
  </div>
</div>

<h3>Add a sync point</h3>
<div class="add">
  <div class="with-button">
    <TextInput
      size="sm"
      labelText="At video time"
      placeholder="0:05:12"
      disabled={!enabled}
      invalid={newInvalid.video}
      invalidText="Use H:MM:SS, MM:SS or seconds"
      bind:value={newVideo}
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
      invalid={newInvalid.ride}
      invalidText="Use HH:MM or HH:MM:SS"
      bind:value={newRide}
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
    invalid={newInvalid.rate}
    bind:value={newRate}
  />
</div>
<Button size="small" kind="tertiary" icon={Add} disabled={!enabled} on:click={addPoint}>
  Add sync point
</Button>

<div class="goto">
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
    on:keydown={onEnter(applyGoto)}
  />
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
  .hint {
    font-size: 0.875rem;
    color: var(--cds-text-02, #525252);
    margin-bottom: 1rem;
  }
  h3 {
    font-size: 0.875rem;
    font-weight: 600;
    margin: 1rem 0 0.5rem;
  }
  table {
    width: 100%;
    border-collapse: collapse;
  }
  th {
    font-size: 0.75rem;
    font-weight: 400;
    color: var(--cds-text-02, #525252);
    text-align: left;
    padding: 0 0.25rem 0.25rem;
  }
  td {
    padding: 0.25rem;
    vertical-align: top;
  }
  td:last-child,
  th:last-child {
    width: 2.5rem;
  }
  th:nth-child(3) {
    width: 5rem;
  }
  tr.active td {
    background: var(--cds-highlight, #d0e2ff);
  }
  .nudge {
    margin: 0.75rem 0 0;
  }
  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
    margin-top: 0.25rem;
  }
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
  .goto {
    margin-top: 1rem;
  }
  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }
</style>
