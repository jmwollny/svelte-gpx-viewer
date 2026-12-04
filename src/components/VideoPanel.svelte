<script>
  // Plays the GoPro clips loaded with the route, one after another.
  //
  // Two <video> elements sit on top of each other: the visible one plays the
  // current clip while the hidden one preloads the next, and the player
  // swaps them when a clip ends, so there's no black frame between chapters.
  // The player picks which clip goes in which element (it sets `src`), and
  // says which is visible through routeStore.videoSlot. Once attached, the
  // video is the player's clock: the map follows it, and the app's playback
  // controls operate it. If the browser can't play a clip, the map plays on
  // its own.
  import { onDestroy } from 'svelte';
  import { routeStore } from '../stores/routeStore.js';
  import { settingsStore } from '../stores/settingsStore.js';

  export let player;
  /** The browser's own controls. Off in overlay mode, so they can't appear in a recording. */
  export let controls = true;

  let first = null;
  let second = null;
  let failed = false;

  $: videos = $routeStore.videos;
  $: slot = $routeStore.videoSlot;
  $: active = videos[$routeStore.activeVideo] ?? videos[0];
  // A string, so it only counts as changed when different clips are loaded
  // (the store updates many times a second during playback)
  $: playlistKey = videos.map((v) => v.url).join('|');

  // New clips get a fresh chance to play
  const reset = () => (failed = false);
  $: playlistKey, reset();

  // Hand the elements to the player whenever they change (including to null
  // when the videos go away)
  $: player.setVideoElements(failed || !first || !second ? null : [first, second]);

  // Muted from the Playback panel, for recordings without the camera's sound
  $: for (const el of [first, second]) if (el) el.muted = $settingsStore.muteVideo;

  const onError = () => {
    failed = true;
  };

  onDestroy(() => player.setVideoElements(null));
</script>

{#if videos.length}
  <div class="video-frame">
    <div class="stack">
      <!-- svelte-ignore a11y-media-has-caption -->
      <video
        bind:this={first}
        class:standby={slot !== 0}
        aria-hidden={slot !== 0}
        {controls}
        playsinline
        preload="auto"
        data-testid={slot === 0 ? 'video' : 'video-standby'}
        on:error={onError}
      />
      <!-- svelte-ignore a11y-media-has-caption -->
      <video
        bind:this={second}
        class:standby={slot !== 1}
        aria-hidden={slot !== 1}
        {controls}
        playsinline
        preload="auto"
        data-testid={slot === 1 ? 'video' : 'video-standby'}
        on:error={onError}
      />
    </div>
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
    /* The same width as the map below it (see App.svelte) */
    width: var(--media-width, min(100%, 640px));
    flex: 0 0 auto;
  }
  /* Both videos in the same grid cell, one on top of the other */
  .stack {
    display: grid;
  }
  video {
    grid-area: 1 / 1;
    display: block;
    width: 100%;
    aspect-ratio: 16 / 9;
    background: #000;
    border-radius: 8px;
  }
  /* The preloading video stays laid out (so it keeps loading) but unseen */
  video.standby {
    visibility: hidden;
    pointer-events: none;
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
