<script>
  import { Map } from 'mapbox-gl';
  import '../../node_modules/mapbox-gl/dist/mapbox-gl.css';
  import { onMount, onDestroy, tick } from 'svelte';
  import { MAPBOX_TOKEN } from '../config.js';
  import { DEFAULT_ZOOM } from '../lib/camera.js';

  export let map;
  /** Fill the whole window (overlay mode) instead of the framed square */
  export let fill = false;
  /**
   * Match a video shown above the map: 16:9, the width set by the
   * --media-width CSS variable (see App.svelte), instead of a square
   */
  export let wide = false;

  let mapContainer;
  let frame;

  // The map canvas doesn't follow its container's size by itself here, so
  // resize it after the layout changes.
  const resizeAfterLayout = async () => {
    await tick();
    if (map) map.resize();
  };
  $: fill, wide, resizeAfterLayout();

  // Also whenever the frame's size changes some other way, such as the map
  // being moved into a corner in overlay mode
  let resizeObserver;
  onMount(() => {
    if (typeof ResizeObserver === 'undefined') return;
    resizeObserver = new ResizeObserver(() => map?.resize());
    resizeObserver.observe(frame);
  });

  onMount(() => {
    if (!MAPBOX_TOKEN) return;
    map = createMap();
    map.on('style.load', () => {
      map.addSource('mapbox-dem', {
        type: 'raster-dem',
        url: 'mapbox://mapbox.mapbox-terrain-dem-v1',
        tileSize: 512,
        maxzoom: 14,
      });
      // add the DEM source as a terrain layer with exaggerated height
      map.setTerrain({ source: 'mapbox-dem', exaggeration: 2.0 });
    });
    map.on('load', async () => {
      // Don't auto-load a route - wait for user to upload a GPX file
      // Just set up empty layers
      
      map.addSource('mapbox-terrain', {
        type: 'vector',
        url: 'mapbox://mapbox.mapbox-terrain-v2',
      });
      map.addLayer({
        id: 'terrain-data',
        type: 'line',
        source: 'mapbox-terrain',
        'source-layer': 'contour',
        layout: {
          'line-join': 'round',
          'line-cap': 'round',
        },
        paint: {
          'line-color': 'lightgray',
          'line-width': 3,
        },
      });

      map.addSource('route_in_progress', {
        type: 'geojson',
        data: {
          type: 'Feature',
          geometry: {
            type: 'MultiLineString',
            coordinates: [[]]
          }
        },
      });
      map.addLayer({
        id: 'route_in_progress',
        type: 'line',
        source: 'route_in_progress',
        paint: {
          'line-color': 'red',
          'line-opacity': 0.5,
          'line-width': 8,
        },
      });

      map.addSource('point', {
        type: 'geojson',
        data: {
          type: 'Feature',
          geometry: {
            type: 'Point',
            coordinates: [0, 0]
          }
        },
      });
      map.addLayer({
        id: 'point',
        source: 'point',
        type: 'circle',
        paint: {
          'circle-radius': 8,
          'circle-color': 'red',
        },
      });
    });
  });

  onDestroy(() => {
    resizeObserver?.disconnect();
    if (map) map.remove();
  });

  const createMap = () =>
    new Map({
      container: mapContainer,
      accessToken: MAPBOX_TOKEN,
      style: 'mapbox://styles/mapbox/outdoors-v12',
      center: [-0.021451805, 51.460554041], // ladywell, london
      zoom: DEFAULT_ZOOM,
    });
</script>

<!--
  The frame holds the map and anything laid over it (the default slot, e.g.
  ride stats). Mapbox wants its own container empty, so overlays go in the
  frame rather than inside .map.
-->
<div class="map-wrap">
  <div class="frame" class:wide class:fill bind:this={frame} data-testid="map">
    <div class="map" bind:this={mapContainer} />
    {#if !MAPBOX_TOKEN}
      <p class="no-token">
        No Mapbox token. Copy <code>.env.example</code> to <code>.env</code>, add your token,
        and rebuild.
      </p>
    {/if}
    <slot />
  </div>
</div>

<style>
  .map-wrap {
    width: 100%;
    height: 100%;
    display: flex;
    justify-content: center;
    align-items: center;
  }

  .frame {
    position: relative;
    overflow: hidden;
    width: min(100%, 600px);
    height: min(100%, 600px);
    aspect-ratio: 1;
    border-radius: 8px;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  }

  /* The same 16:9 box as the video above it */
  .frame.wide {
    width: var(--media-width, min(100%, 640px));
    height: auto;
    aspect-ratio: 16 / 9;
  }

  /* After .wide, so overlay mode wins */
  .frame.fill {
    width: 100vw;
    height: 100vh;
    aspect-ratio: auto;
    border-radius: 0;
    box-shadow: none;
  }

  .map {
    position: absolute;
    inset: 0;
  }

  .no-token {
    position: absolute;
    inset: 0;
    padding: 2rem;
    text-align: center;
  }
</style>