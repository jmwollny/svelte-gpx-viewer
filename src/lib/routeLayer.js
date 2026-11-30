// Draws the ride on the map: the line ridden so far and the position marker.
// The 'route_in_progress' and 'point' sources are created by MapView once the
// map has loaded; until then drawing is a no-op.

const setSourceData = (map, id, data) => {
  const source = map && map.getSource(id);
  if (source) source.setData(data);
};

/**
 * @param {() => import('mapbox-gl').Map | undefined} getMap
 */
export const createRouteLayer = (getMap) => {
  let coords = [];
  let drawn = []; // coords[0..n], the part of the line on the map
  let marker = null; // [lon, lat] of the marker

  const redrawLine = () =>
    setSourceData(getMap(), 'route_in_progress', {
      type: 'Feature',
      geometry: { type: 'LineString', coordinates: drawn },
    });

  /** Moves the marker to `lngLat`, which may be between two points. */
  const setMarker = (lngLat) => {
    marker = lngLat;
    if (lngLat) setSourceData(getMap(), 'point', { type: 'Point', coordinates: lngLat });
  };

  return {
    setMarker,

    /** Starts a new route, drawn up to its first point. */
    setRoute(newCoords) {
      coords = newCoords;
      drawn = coords.slice(0, 1);
      redrawLine();
      setMarker(coords[0] ?? null);
    },

    /** Draws the line from the start up to and including point `index`. */
    drawTo(index) {
      if (coords.length === 0) return;
      const end = Math.min(Math.max(index, 0), coords.length - 1) + 1;
      if (drawn.length === end) return;
      if (drawn.length > end) {
        drawn.length = end;
      } else {
        for (let i = drawn.length; i < end; i++) drawn.push(coords[i]);
      }
      redrawLine();
    },

    /** Where the marker is now, or null before a route is loaded. */
    markerPosition: () => marker,
  };
};
