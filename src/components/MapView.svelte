<script>
  import { Map } from 'mapbox-gl';
  import '../../node_modules/mapbox-gl/dist/mapbox-gl.css';
  import { onMount, onDestroy } from 'svelte';
  import { routeStore } from '../stores/routeStore.js';

  export let map;

  let mapContainer;
  let trackpoints;
  let trackpointsInProgress;
  let coordinates;
  let coordinateCount;
  let position;

  routeStore.subscribe(state => {
    trackpoints = state.trackpoints;
    trackpointsInProgress = state.trackpointsInProgress;
    coordinates = state.coordinates;
    coordinateCount = state.coordinateCount;
    position = state.position;
  });

  onMount(() => {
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
    if (map) map.remove();
  });

  const createMap = (zoom = 15, position = 0) => {
    const start = {
      center: [-0.021451805, 51.460554041], // ladywell, london
      zoom,
    };
    return new Map({
      container: mapContainer,
      accessToken:
        'pk.eyJ1Ijoiam13b2xsbnkiLCJhIjoiY2txNmJ2OW41MWR5YjJ1a2Fha3lyNmhhNiJ9.wzI06gULnW-it7DCJfzsxg',
      style: 'mapbox://styles/mapbox/outdoors-v12',
      ...start,
    });
  };
</script>

<div class="map-wrap">
  <div class="map" bind:this={mapContainer} />
</div>

<style>
  .map-wrap {
    width: 100%;
    height: 100%;
    display: flex;
    justify-content: center;
    align-items: center;
  }

  .map {
    width: min(100%, 600px);
    height: min(100%, 600px);
    aspect-ratio: 1;
    border-radius: 8px;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  }
</style>