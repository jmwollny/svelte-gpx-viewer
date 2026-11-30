<script>
  // Adds GoPro clips to the loaded ride: the ride stays the route, and the
  // clips play one after another beside the map, each placed in time by its
  // own GPS. Choose all the chapters of a recording at once.
  import { Button, FileUploaderButton } from 'carbon-components-svelte';

  export let player;
  export let disabled = false;
  /** How many clips are attached */
  export let clipCount = 0;

  let loading = false;
  let files = [];

  const attach = async (e) => {
    const chosen = e.detail;
    if (!chosen?.length) return;
    loading = true;
    try {
      await player.attachVideo(chosen);
    } catch (err) {
      const names = chosen.map((f) => f.name).join(', ');
      alert(`Could not add ${names}: ${err.message}`);
    } finally {
      loading = false;
    }
  };
</script>

<div class="attach">
  <FileUploaderButton
    size="small"
    kind="tertiary"
    labelText={loading ? 'Reading videos…' : clipCount ? 'Change GoPro videos' : 'Add GoPro videos'}
    disableLabelChanges
    multiple
    disabled={disabled || loading}
    accept={['.mp4', '.lrv']}
    {files}
    on:change={attach}
  />
  {#if clipCount}
    <Button size="small" kind="ghost" on:click={player.detachVideos}>Remove videos</Button>
  {/if}
</div>

<style>
  .attach {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-bottom: 1rem;
  }
</style>
