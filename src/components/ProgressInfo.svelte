<script>
  import { routeStore } from '../stores/routeStore.js';
  import { formatClock } from '../lib/timecode.js';

  $: ({ position, longLat, zoom, pitch, timestamps, elevations, speeds, timeZone } = $routeStore);
  $: pointCount = $routeStore.coords.length;
  $: elevation = elevations[position] ?? null;
  $: speed = speeds[position] ?? null;

  const formatCount = (n) => n.toLocaleString();
  const formatSpeed = (metresPerSecond) =>
    metresPerSecond === null ? '–' : `${(metresPerSecond * 3.6).toFixed(1)} km/h`;
  const formatElevation = (metres) => (metres === null ? '–' : `${Math.round(metres)} m`);
  const formatLngLat = (lngLat) =>
    lngLat ? `${Number(lngLat[1]).toFixed(5)}, ${Number(lngLat[0]).toFixed(5)}` : '–';
  const formatDuration = (ms) => {
    const minutes = Math.round(ms / 60000);
    return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`;
  };
</script>

<dl class="info">
  <div>
    <dt>Point</dt>
    <dd>{pointCount ? `${formatCount(position + 1)} / ${formatCount(pointCount)}` : '–'}</dd>
  </div>
  <div class="wide">
    <dt>Lat, long</dt>
    <dd>{formatLngLat(longLat)}</dd>
  </div>
  <div>
    <dt>Speed</dt>
    <dd>{formatSpeed(speed)}</dd>
  </div>
  <div>
    <dt>Elevation</dt>
    <dd>{formatElevation(elevation)}</dd>
  </div>
  <div>
    <dt>Zoom</dt>
    <dd>{zoom}</dd>
  </div>
  <div>
    <dt>Pitch</dt>
    <dd>{pitch}°</dd>
  </div>
  {#if timestamps.length > 0}
    <div>
      <dt>Start</dt>
      <dd>{formatClock(timestamps[0], { timeZone })}</dd>
    </div>
    <div>
      <dt>Finish</dt>
      <dd>{formatClock(timestamps[timestamps.length - 1], { timeZone })}</dd>
    </div>
    <div>
      <dt>Elapsed</dt>
      <dd>{formatDuration(timestamps[timestamps.length - 1] - timestamps[0])}</dd>
    </div>
  {/if}
</dl>

<style>
  .info {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(7rem, 1fr));
    gap: 0.75rem 1rem;
  }
  .wide {
    grid-column: span 2;
  }
  dt {
    font-size: 0.75rem;
    color: var(--cds-text-02, #525252);
  }
  dd {
    font-size: 0.875rem;
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
  }
</style>
