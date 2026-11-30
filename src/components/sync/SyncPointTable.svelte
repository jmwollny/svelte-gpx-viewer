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
  /** Time zone the ride clock is shown in */
  export let timeZone;

  // What each row shows, rebuilt whenever the points change.
  //
  // Careful: in Svelte 3, binding to or mutating a variable set by a `$:`
  // statement also marks that statement's inputs (`points`) as changed. That
  // rebuilds the rows and throws away what was typed. So the inputs take
  // their value one way and report edits through on:change, `rows` is never
  // mutated, and the invalid flags live in their own variable.
  const toRow = (p, timeZone) => ({
    video: formatTimecode(p.videoTime),
    ride: formatClock(p.rideTime, { tenths: true, timeZone }),
    rate: p.rate,
  });
  let rows = [];
  $: rows = points.map((p) => toRow(p, timeZone));

  // Fields holding text that couldn't be used, as "row.field" keys. Cleared
  // when the points change, through a function so it isn't tied to `points`.
  let invalid = {};
  const clearInvalid = () => (invalid = {});
  $: points, timeZone, clearInvalid();

  const parsers = { video: parseTimecode, ride: (text) => parseRide(text), rate: parseRate };
  const keys = { video: 'videoTime', ride: 'rideTime', rate: 'rate' };

  // `input` is the text (or number, for the rate) the user entered
  const updatePoint = (i, field, input) => {
    const parsed = parsers[field](input);
    invalid = { ...invalid, [`${i}.${field}`]: parsed === null };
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
            invalid={invalid[`${i}.video`]}
            invalidText="H:MM:SS"
            value={row.video}
            on:change={(e) => updatePoint(i, 'video', e.detail)}
          />
        </td>
        <td>
          <TextInput
            size="sm"
            hideLabel
            labelText="Ride clock of sync point {i + 1}"
            disabled={!enabled}
            invalid={invalid[`${i}.ride`]}
            invalidText="HH:MM:SS"
            value={row.ride}
            on:change={(e) => updatePoint(i, 'ride', e.detail)}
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
            invalid={invalid[`${i}.rate`]}
            value={row.rate}
            on:change={(e) => updatePoint(i, 'rate', e.detail)}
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
