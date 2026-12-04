<script>
  // Shows the overlay shortcuts for a few seconds after entering overlay
  // mode, or when H asks for them again, then fades out so it is not in the
  // recording.
  import { onDestroy } from 'svelte';
  import { fade } from 'svelte/transition';
  import { hintRequests, overlayStore } from '../stores/overlayStore.js';
  import { routeStore } from '../stores/routeStore.js';

  export let duration = 3000;

  let visible = false;
  let timer;

  const show = () => {
    visible = true;
    clearTimeout(timer);
    timer = setTimeout(() => (visible = false), duration);
  };

  const hide = () => {
    visible = false;
    clearTimeout(timer);
  };

  // Shown on entering overlay mode, and again (with the timer restarted) for
  // each H press, which bumps hintRequests
  $: if ($overlayStore) show($hintRequests);
  else hide();

  onDestroy(() => clearTimeout(timer));
</script>

{#if visible}
  <div class="hint" role="status" out:fade={{ duration: 400 }}>
    <kbd>Space</kbd> play/pause · <kbd>R</kbd> restart ·
    {#if $routeStore.videos.length}<kbd>V</kbd> video layout ·{/if}
    <kbd>H</kbd> this help · <kbd>O</kbd> or <kbd>Esc</kbd> exit overlay
  </div>
{/if}

<style>
  .hint {
    position: fixed;
    left: 50%;
    bottom: 2rem;
    transform: translateX(-50%);
    z-index: 10;
    padding: 0.5rem 1rem;
    background: rgba(22, 22, 22, 0.85);
    color: #f4f4f4;
    font-size: 0.875rem;
    border-radius: 4px;
    white-space: nowrap;
  }
  kbd {
    font-family: inherit;
    font-weight: 600;
  }
</style>
