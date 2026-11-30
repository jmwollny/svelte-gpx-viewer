<script>
  // Plays the GoPro clips loaded with the route, one after another. The
  // player decides which clip is in the <video> (it sets `src`), and once
  // attached the video is the player's clock: the map follows it, and the
  // app's playback controls operate it. If the browser can't play a clip,
  // the map plays on its own.
  import { onDestroy } from 'svelte';
  import { routeStore } from '../stores/routeStore.js';

  export let player;

  let element = null;
  let failed = false;

  $: videos = $routeStore.videos;
  $: active = videos[$routeStore.activeVideo] ?? videos[0];
  // A string, so it only counts as changed when different clips are loaded
  // (the store updates many times a second during playback)
  $: playlistKey = videos.map((v) => v.url).join('|');

  // New clips get a fresh chance to play
  const reset = () => (failed = false);
  $: playlistKey, reset();

  // Hand the element to the player whenever it changes (including to null
  // when the videos go away)
  $: player.setVideoElement(failed ? null : element);

  const onError = () => {
    failed = true;
  };

  onDestroy(() => player.setVideoElement(null));
</script>

{#if videos.length}
  <div class="video-frame">
    <!-- svelte-ignore a11y-media-has-caption -->
    <video
      bind:this={element}
      controls
      playsinline
      preload="metadata"
      data-testid="video"
      on:error={onError}
    />
    {#if videos.length > 1}
      <p class="clip">Clip {videos.indexOf(active) + 1} of {videos.length}: {active.name}</p>
    {/if}
    {#if failed}
      <p class="error" role="alert">
        This browser can't play {active.name}. GoPro's high-quality modes use HEVC (H.265), which
        Safari and Chrome on a Mac can usually play. You can also load the .LRV previews instead.
        The map still plays on its own.
      </p>
    {/if}
  </div>
{/if}

<style>
  .video-frame {
    width: min(100%, 640px);
    flex: 0 0 auto;
  }
  video {
    display: block;
    width: 100%;
    aspect-ratio: 16 / 9;
    background: #000;
    border-radius: 8px;
  }
  .clip {
    margin-top: 0.25rem;
    font-size: 0.75rem;
    color: var(--cds-text-02, #525252);
  }
  .error {
    margin-top: 0.5rem;
    font-size: 0.875rem;
    color: var(--cds-text-error, #da1e28);
  }
</style>
