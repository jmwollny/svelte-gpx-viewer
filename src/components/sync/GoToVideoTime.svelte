<script>
  import { TextInput } from 'carbon-components-svelte';
  import { parseTimecode } from '../../lib/timecode.js';
  import { onEnter } from '../../lib/events.js';

  export let player;
  export let enabled;

  let text = '';
  let invalid = false;

  const apply = () => {
    const seconds = parseTimecode(text);
    invalid = seconds === null;
    if (!invalid) player.seekVideoTime(seconds);
  };
</script>

<div class="goto">
  <TextInput
    size="sm"
    labelText="Go to video time"
    placeholder="0:12:34"
    helperText="Press Enter to jump"
    disabled={!enabled}
    {invalid}
    invalidText="Use H:MM:SS, MM:SS or seconds"
    bind:value={text}
    on:change={apply}
    on:keydown={onEnter(apply)}
  />
</div>

<style>
  .goto {
    margin-top: 1rem;
  }
</style>
