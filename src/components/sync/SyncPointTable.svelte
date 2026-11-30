<script>
  import { Button, NumberInput, TextInput } from 'carbon-components-svelte';
  import TrashCan from 'carbon-icons-svelte/lib/TrashCan.svelte';
  import { parseRate } from '../../lib/sync.js';
  import { formatClock, formatTimecode, parseTimecode } from '../../lib/timecode.js';

  export let player;
  /** Sync points, sorted by video time */
  export let points;
  /** Index of the point in force now (highlighted), or -1 */
  export let active;
  export let enabled;
  /** Ride clock text to epoch ms, or null */
  export let parseRide;

  // Editable text for each sync point, rebuilt whenever the points change
  const toRow = (p) => ({
    video: formatTimecode(p.videoTime),
    ride: formatClock(p.rideTime, true),
    rate: p.rate,
    invalid: {},
  });
  let rows = [];
  $: rows = points.map(toRow);

  const parsers = {
    video: (row) => parseTimecode(row.video),
    ride: (row) => parseRide(row.ride),
    rate: (row) => parseRate(row.rate),
  };
  const keys = { video: 'videoTime', ride: 'rideTime', rate: 'rate' };

  const updatePoint = (i, field) => {
    const parsed = parsers[field](rows[i]);
    rows[i].invalid[field] = parsed === null;
    rows = rows;
    if (parsed === null) return;
    player.setSyncPoints(points.map((p, j) => (j === i ? { ...p, [keys[field]]: parsed } : p)));
  };

  const removePoint = (i) => player.setSyncPoints(points.filter((_, j) => j !== i));
</script>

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

<style>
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
  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }
</style>
