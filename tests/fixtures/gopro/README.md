# GoPro test fixtures

Public sample data, not anyone's rides.

- `hero8-no-fix.mp4`: the first 3 seconds of `samples/hero8.mp4` from
  [gopro/gpmf-parser](https://github.com/gopro/gpmf-parser) (Apache-2.0). The video
  is re-encoded to 64 px wide to keep the file small; the GoPro telemetry track
  (`gpmd`, "GoPro MET") is copied unchanged. Its GPS had **no fix**, so every GPS
  sample is junk (a point in the Pacific at about 9,500 m).
- `no-telemetry.mp4`: 1 second of the same video with no telemetry track.
- `hero7-fix.raw`: raw GPMF telemetry (no video) from `samples/hero7.raw` in
  [JuanIrache/gopro-telemetry](https://github.com/JuanIrache/gopro-telemetry) (ISC).
  HERO7 Black, 3D GPS fix throughout, on the coast near Vigo, Spain.

The MP4s were made with:

```sh
ffmpeg -i hero8.mp4 -t 3 -map 0:0 -map 0:3 -vf scale=64:-2 -c:v libx264 -crf 45 \
  -map_metadata 0 -c:d copy -copy_unknown -tag:d:0 gpmd -metadata:s:d:0 handler_name="GoPro MET" hero8-no-fix.mp4
ffmpeg -i hero8.mp4 -t 1 -map 0:0 -vf scale=64:-2 -c:v libx264 -crf 45 no-telemetry.mp4
```
