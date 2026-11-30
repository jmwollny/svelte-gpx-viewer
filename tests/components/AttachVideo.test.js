import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/svelte';
import AttachVideo from '../../src/components/sync/AttachVideo.svelte';
import { chooseFile, createFakePlayer } from '../helpers/ui.js';

const input = () => document.querySelector('input[type=file]');
const fakePlayer = () => ({ ...createFakePlayer(), attachVideo: vi.fn().mockResolvedValue('gps') });

describe('AttachVideo', () => {
  it('adds the chosen GoPro clip to the ride', async () => {
    const player = fakePlayer();
    render(AttachVideo, { player });
    expect(screen.getByText('Add GoPro video')).toBeTruthy();
    expect(input().getAttribute('accept')).toBe('.mp4,.lrv');
    const file = { name: 'GX010001.MP4' };
    await chooseFile(input(), file);
    expect(player.attachVideo).toHaveBeenCalledWith(file);
  });

  it('offers to change the video once one is added', () => {
    render(AttachVideo, { player: fakePlayer(), hasVideo: true });
    expect(screen.getByText('Change GoPro video')).toBeTruthy();
  });

  it('is disabled without a timed ride', () => {
    render(AttachVideo, { player: fakePlayer(), disabled: true });
    expect(input().disabled).toBe(true);
  });

  it('says why a clip could not be added', async () => {
    const alert = vi.fn();
    vi.stubGlobal('alert', alert);
    const player = fakePlayer();
    player.attachVideo.mockRejectedValue(new Error('it was recorded 09:00–09:10, outside this ride'));
    render(AttachVideo, { player });
    await chooseFile(input(), { name: 'GX010001.MP4' });
    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith('Could not add GX010001.MP4: it was recorded 09:00–09:10, outside this ride')
    );
  });
});
