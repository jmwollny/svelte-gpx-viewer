<script>
  // Plays the GoPro video the route came from. Once attached, the video is
  // the player's clock: the map follows it, and the app's playback controls
  // operate it. If the browser can't play it, the map plays on its own.
  import { onDestroy } from 'svelte';
  import { routeStore } from '../stores/routeStore.js';

  export let player;

  let element = null;
  let failed = false;

  $: video = $routeStore.video;
  // A string, so it only counts as changed when a new video is loaded (the
  // store updates many times a second during playback)
  $: videoUrl = video?.url ?? null;

  // A new video gets a fresh chance to play
  const reset = () => (failed = false);
  $: videoUrl, reset();

  // Hand the element to the player whenever it changes (including to null
  // when the video goes away)
  $: player.setVideoElement(failed ? null : element);

  const onError = () => {
    failed = true;
  };

  onDestroy(() => player.setVideoElement(null));
</script>

{#if video}
  <div class="video-frame">
    {#key video.url}
      <!-- svelte-ignore a11y-media-has-caption -->
      <video
        bind:this={element}
        src={video.url}
        controls
        playsinline
        preload="metadata"
        data-testid="video"
        on:error={onError}
      />
    {/key}
    {#if failed}
      <p class="error" role="alert">
        This browser can't play {video.name}. GoPro's high-quality modes use HEVC (H.265), which
        Safari and Chrome on a Mac can usually play. You can also load the clip's .LRV preview
        instead. The map still plays on its own.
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
  .error {
    margin-top: 0.5rem;
    font-size: 0.875rem;
    color: var(--cds-text-error, #da1e28);
  }
</style>
