<script>
  import { Slider } from 'carbon-components-svelte';
  import { routeStore } from '../stores/routeStore.js';

  export let stop;
  export let seek;
</script>

<Slider
  labelText="Position on route"
  fullWidth
  hideTextInput
  disabled={$routeStore.coordinateCount === 0}
  bind:value={$routeStore.position}
  min={0}
  max={Math.max($routeStore.coordinateCount - 1, 1)}
  on:input={() => stop()}
  on:change={() => seek()}
></Slider>
