import { writable } from 'svelte/store';

// Ground height (metres) under the marker, from Mapbox's elevation model.
// Null until the map's terrain tiles for that spot have loaded. Written by
// the player whenever the marker moves, and when the map finishes loading.
export const initialTerrainState = () => ({ elevation: null });

export const terrainStore = writable(initialTerrainState());
