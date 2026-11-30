<script>
  import { Slider } from 'carbon-components-svelte';
  import { routeStore } from '../stores/routeStore.js';

  export let player;
</script>

<Slider
  labelText="Position on route"
  fullWidth
  hideTextInput
  disabled={$routeStore.coords.length === 0}
  bind:value={$routeStore.position}
  min={0}
  max={Math.max($routeStore.coords.length - 1, 1)}
  on:input={() => player.stop()}
  on:change={() => player.seek()}
></Slider>
