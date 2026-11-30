<script>
  import { ComboBox } from 'carbon-components-svelte';
  import { browserTimeZone, listTimeZones, timeZoneLabel } from '../../lib/timezone.js';

  export let player;
  /** The ride clock's time zone */
  export let timeZone;
  /** Ride start (epoch ms), to name the zone as it was on the day (BST or GMT) */
  export let rideStart;
  export let disabled = false;

  const items = listTimeZones().map((zone) => ({ id: zone, text: zone.replaceAll('_', ' ') }));

  // Type any part of the name: "paris", "new york", "london"
  const shouldFilterItem = (item, value) =>
    !value || item.text.toLowerCase().includes(value.toLowerCase());

  $: label = rideStart ? timeZoneLabel(rideStart, timeZone) : '';
</script>

<ComboBox
  size="sm"
  titleText="Ride clock time zone"
  aria-label="Ride clock time zone"
  placeholder="Search, e.g. Paris"
  helperText={label ? `Clock times use ${label}. Saved with this ride.` : ''}
  {items}
  {shouldFilterItem}
  {disabled}
  selectedId={timeZone}
  on:select={(e) => player.setTimeZone(e.detail.selectedId)}
  on:clear={() => player.setTimeZone(browserTimeZone())}
/>
