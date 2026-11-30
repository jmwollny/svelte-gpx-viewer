<script>
  import { routeStore } from '../stores/routeStore.js';
  import { clockStore } from '../stores/clockStore.js';
  import { segmentAtVideoTime } from '../lib/sync.js';
  import { clockTimeNearRide } from '../lib/timecode.js';
  import VideoClock from './sync/VideoClock.svelte';
  import SyncPointTable from './sync/SyncPointTable.svelte';
  import SyncNudge from './sync/SyncNudge.svelte';
  import AddSyncPoint from './sync/AddSyncPoint.svelte';
  import GoToVideoTime from './sync/GoToVideoTime.svelte';
  import TimeZonePicker from './sync/TimeZonePicker.svelte';
  import AttachVideo from './sync/AttachVideo.svelte';

  export let player;

  $: timestamps = $routeStore.timestamps;
  $: rideStart = timestamps[0];
  $: rideEnd = timestamps[timestamps.length - 1];
  $: hasTimes = timestamps.length > 1;
  $: enabled = hasTimes && $routeStore.realTime;
  $: videos = $routeStore.videos;
  $: byCameraClock = videos.filter((v) => v.syncedBy === 'camera-clock').map((v) => v.name);

  // A string copy of the sync points. Svelte only re-runs statements that
  // depend on it when its content changes, not on every store update, so
  // playback doesn't overwrite what you are typing in the child components.
  $: pointsKey = JSON.stringify($routeStore.syncPoints);
  $: points = JSON.parse(pointsKey);

  // The sync point in force at the current video time
  $: active = enabled && points.length ? segmentAtVideoTime(points, $clockStore.videoTime ?? 0) : -1;

  // Ride clock text ("12:03:40", in the ride's time zone) to epoch ms on the
  // ride's day, or null
  $: timeZone = $routeStore.timeZone;
  $: parseRide = (text) => clockTimeNearRide(text, rideStart, rideEnd, timeZone);
</script>

<AttachVideo {player} disabled={!hasTimes} clipCount={videos.length} />

<VideoClock {enabled} {timeZone} />

{#if !hasTimes}
  <p class="hint">Load a GPX file with timestamps to sync it to a video.</p>
{:else if !$routeStore.realTime}
  <p class="hint">Turn on Real-time to sync the map to video time.</p>
{:else if byCameraClock.length}
  <p class="hint warning">
    {byCameraClock.join(', ')} had no GPS fix, so {byCameraClock.length > 1 ? 'they were' : 'it was'}
    placed using the camera's clock, which can be off by seconds or more. Check against the map
    and nudge the sync {byCameraClock.length > 1 ? 'points' : 'point'} below.
  </p>
{:else if videos.length}
  <p class="hint">
    Synced to {videos.length > 1 ? `${videos.length} clips` : videos[0].name} automatically, from
    the GPS clock {videos.length > 1 ? 'they' : 'it'} recorded{videos.length > 1
      ? ', one sync point per clip'
      : ''}. Only change the sync points below if something looks off.
  </p>
{:else}
  <p class="hint">
    Each sync point sets the ride clock shown at a video time, until the next point.
    Add one at each cut in your edit.
  </p>
{/if}

<TimeZonePicker {player} {timeZone} {rideStart} disabled={!hasTimes} />

<h3>Sync points</h3>
<SyncPointTable {player} {points} {active} {enabled} {parseRide} {timeZone} />
<SyncNudge {player} {points} {active} {enabled} />

<h3>Add a sync point</h3>
<AddSyncPoint {player} {points} {active} {enabled} {parseRide} {timeZone} />

<GoToVideoTime {player} {enabled} />

<style>
  .hint {
    font-size: 0.875rem;
    color: var(--cds-text-02, #525252);
    margin-bottom: 1rem;
  }
  .hint.warning {
    color: var(--cds-text-error, #da1e28);
  }
  h3 {
    font-size: 0.875rem;
    font-weight: 600;
    margin: 1rem 0 0.5rem;
  }
</style>
