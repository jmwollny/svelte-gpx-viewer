<script>
  import { Slider } from 'carbon-components-svelte';
  import { routeStore } from '../stores/routeStore.js';

  export let player;

  // Carbon's Slider fires `change` whenever its value changes, including when
  // playback moves it. Those echo the store's position; only a different
  // value is the user's choice. Seeking on the echoes would seek a playing
  // video back to the start of each GPS point, five times a second.
  const onChange = (e) => {
    if (e.detail !== $routeStore.position) player.seek(e.detail);
  };
</script>

<Slider
  labelText="Position on route"
  fullWidth
  hideTextInput
  disabled={$routeStore.coords.length === 0}
  value={$routeStore.position}
  min={0}
  max={Math.max($routeStore.coords.length - 1, 1)}
  on:input={() => player.stop()}
  on:change={onChange}
></Slider>
