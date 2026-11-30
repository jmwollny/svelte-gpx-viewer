import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import { tick } from 'svelte';

const mapbox = vi.hoisted(() => ({ created: [], resize: vi.fn() }));
vi.mock('mapbox-gl', () => ({
  Map: class {
    constructor(options) {
      mapbox.created.push(options);
    }
    on() {}
    remove() {}
    resize() {
      mapbox.resize();
    }
  },
}));

// MapView reads the token when config.js is first imported, so load a fresh copy per test
const renderMapView = async (props = {}) => {
  vi.resetModules();
  mapbox.created.length = 0;
  const { default: MapView } = await import('../../src/components/MapView.svelte');
  return render(MapView, props);
};

describe('MapView', () => {
  it('creates the map with the token from the environment', async () => {
    await renderMapView();
    expect(mapbox.created).toHaveLength(1);
    expect(mapbox.created[0]).toMatchObject({ accessToken: 'pk.test-token', zoom: 15 });
  });

  it('gives Mapbox an empty container inside the frame, so overlays sit beside it', async () => {
    await renderMapView();
    const { container } = mapbox.created[0];
    expect(container.children).toHaveLength(0);
    expect(screen.getByTestId('map').contains(container)).toBe(true);
  });

  it('explains what to do when there is no token', async () => {
    vi.stubEnv('MAPBOX_TOKEN', '');
    await renderMapView();
    expect(mapbox.created).toHaveLength(0);
    expect(screen.getByText(/No Mapbox token/)).toBeTruthy();
    vi.unstubAllEnvs();
  });

  it('becomes a 16:9 box matching the video above it, and resizes the map', async () => {
    const { component } = await renderMapView();
    expect(screen.getByTestId('map').classList.contains('wide')).toBe(false);
    mapbox.resize.mockClear();
    component.$set({ wide: true });
    await tick();
    await tick();
    expect(screen.getByTestId('map').classList.contains('wide')).toBe(true);
    expect(mapbox.resize).toHaveBeenCalled();
  });

  it('fills the window and resizes the map when asked', async () => {
    const { component } = await renderMapView();
    mapbox.resize.mockClear();
    component.$set({ fill: true });
    await tick();
    await tick();
    expect(screen.getByTestId('map').classList.contains('fill')).toBe(true);
    expect(mapbox.resize).toHaveBeenCalled();
  });
});
