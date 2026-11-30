import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
  plugins: [svelte()],
  // Use Svelte's browser build (not the server one) so components mount in jsdom
  resolve: { conditions: ['browser'] },
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.js'],
    setupFiles: ['tests/setup.js'],
    // Clock-time tests rely on UK time, including the BST/GMT switch
    env: { TZ: 'Europe/London', MAPBOX_TOKEN: 'pk.test-token' },
    // Carbon ships .svelte sources, which need compiling
    server: { deps: { inline: [/carbon-components-svelte/, /carbon-icons-svelte/] } },
  },
});
