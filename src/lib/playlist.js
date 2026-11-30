// Several GoPro clips (such as the chapters of one recording, GX01…, GX02…)
// played one after another as a single video timeline. Pure functions.
//
// A clip: { url, name, syncedBy, duration (s), rideStart (epoch ms of its
// first frame) }. In a playlist the clips are in recording order and each
// has an `offset`: where it starts on the combined timeline, in seconds.

/**
 * Orders clips by when they were recorded and lays them end to end.
 * @param {{ duration: number, rideStart: number }[]} clips
 */
export const buildPlaylist = (clips) => {
  let offset = 0;
  return [...clips]
    .sort((a, b) => a.rideStart - b.rideStart)
    .map((clip) => {
      const placed = { ...clip, offset };
      offset += clip.duration;
      return placed;
    });
};

/** Length of the whole playlist in seconds. */
export const playlistDuration = (playlist) =>
  playlist.length ? playlist[playlist.length - 1].offset + playlist[playlist.length - 1].duration : 0;

/**
 * Which clip plays at `time` seconds into the playlist, and how far into it.
 * Clamped to the playlist; the very end is the end of the last clip.
 * @returns {{ index: number, localTime: number }}
 */
export const clipAt = (playlist, time) => {
  const t = Math.min(Math.max(time, 0), playlistDuration(playlist));
  let index = 0;
  for (let i = 1; i < playlist.length; i++) {
    if (playlist[i].offset <= t) index = i;
  }
  return { index, localTime: t - playlist[index].offset };
};

/**
 * One sync point per clip: each clip shows the ride from its own start time,
 * so the gaps between chapters (or between separate recordings) are skipped
 * like cuts in an edit.
 */
export const playlistSyncPoints = (playlist) =>
  playlist.map((clip) => ({ videoTime: clip.offset, rideTime: clip.rideStart, rate: 1 }));
