import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import AttachVideo from '../../src/components/sync/AttachVideo.svelte';
import { createFakePlayer } from '../helpers/ui.js';

const input = () => document.querySelector('input[type=file]');
const fakePlayer = () => ({
  ...createFakePlayer(),
  attachVideo: vi.fn().mockResolvedValue(['gps']),
  detachVideos: vi.fn(),
});
const choose = (files) => {
  Object.defineProperty(input(), 'files', { value: files, configurable: true });
  return fireEvent.change(input());
};

describe('AttachVideo', () => {
  it('adds all the chosen clips to the ride, such as every chapter of a recording', async () => {
    const player = fakePlayer();
    render(AttachVideo, { player });
    expect(screen.getByText('Add GoPro videos')).toBeTruthy();
    expect(input().getAttribute('accept')).toBe('.mp4,.lrv');
    expect(input().multiple).toBe(true);
    const files = [{ name: 'GX010001.MP4' }, { name: 'GX020001.MP4' }];
    await choose(files);
    expect(player.attachVideo).toHaveBeenCalledWith(files);
  });

  it('offers to change or remove the videos once some are added', async () => {
    const player = fakePlayer();
    render(AttachVideo, { player, clipCount: 2 });
    expect(screen.getByText('Change GoPro videos')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Remove videos' }));
    expect(player.detachVideos).toHaveBeenCalledOnce();
  });

  it('has no Remove button before any videos are added', () => {
    render(AttachVideo, { player: fakePlayer() });
    expect(screen.queryByRole('button', { name: 'Remove videos' })).toBeNull();
  });

  it('is disabled without a timed ride', () => {
    render(AttachVideo, { player: fakePlayer(), disabled: true });
    expect(input().disabled).toBe(true);
  });

  it('says why clips could not be added', async () => {
    const alert = vi.fn();
    vi.stubGlobal('alert', alert);
    const player = fakePlayer();
    player.attachVideo.mockRejectedValue(new Error('GX020001.MP4: it was recorded 09:00–09:10, outside this ride'));
    render(AttachVideo, { player });
    await choose([{ name: 'GX010001.MP4' }, { name: 'GX020001.MP4' }]);
    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith(
        'Could not add GX010001.MP4, GX020001.MP4: GX020001.MP4: it was recorded 09:00–09:10, outside this ride'
      )
    );
  });
});
