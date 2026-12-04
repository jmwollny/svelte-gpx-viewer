<script>
  // Listens for keyboard shortcuts (see src/lib/shortcuts.js). Renders nothing.
  import { routeStore } from '../stores/routeStore.js';
  import { hintRequests, overlayStore } from '../stores/overlayStore.js';
  import { nextOverlayVideo, settingsStore } from '../stores/settingsStore.js';
  import { shortcutFor } from '../lib/shortcuts.js';

  export let player;

  // Overlay mode only makes sense once a route is loaded
  const setOverlay = (on) => {
    if (on && $routeStore.coords.length === 0) return;
    overlayStore.set(on);
  };

  const onKeydown = (e) => {
    const action = shortcutFor(e, { overlay: $overlayStore });
    if (!action) return;
    e.preventDefault();
    if (action === 'toggleOverlay') setOverlay(!$overlayStore);
    else if (action === 'exitOverlay') setOverlay(false);
    else if (action === 'showHint') hintRequests.update((n) => n + 1);
    else if (action === 'cycleOverlayVideo') {
      if ($routeStore.videos.length === 0) return;
      settingsStore.update((s) => ({ ...s, overlayVideo: nextOverlayVideo(s.overlayVideo) }));
    }
    else player[action]();
  };
</script>

<svelte:window on:keydown={onKeydown} />
