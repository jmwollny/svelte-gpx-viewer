<script>
  // Adds a GoPro clip to the loaded ride: the ride stays the route, and the
  // clip plays beside the map, placed in time by its own GPS.
  import { FileUploaderButton } from 'carbon-components-svelte';

  export let player;
  export let disabled = false;
  /** Whether a video is already attached */
  export let hasVideo = false;

  let loading = false;
  let files = [];

  const attach = async (e) => {
    const file = e.detail[0];
    if (!file) return;
    loading = true;
    try {
      await player.attachVideo(file);
    } catch (err) {
      alert(`Could not add ${file.name}: ${err.message}`);
    } finally {
      loading = false;
    }
  };
</script>

<div class="attach">
  <FileUploaderButton
    size="small"
    kind="tertiary"
    labelText={loading ? 'Reading video…' : hasVideo ? 'Change GoPro video' : 'Add GoPro video'}
    disableLabelChanges
    disabled={disabled || loading}
    accept={['.mp4', '.lrv']}
    {files}
    on:change={attach}
  />
</div>

<style>
  .attach {
    margin-bottom: 1rem;
  }
</style>
