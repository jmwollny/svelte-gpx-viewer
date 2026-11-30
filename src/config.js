// Settings that come from the environment rather than the source.
//
// MAPBOX_TOKEN is read from `.env` (see `.env.example`) when the bundle is
// built: rollup.config.js swaps `process.env.MAPBOX_TOKEN` for its value.
// In tests it comes from vitest.config.js.

export const MAPBOX_TOKEN = process.env.MAPBOX_TOKEN || '';
