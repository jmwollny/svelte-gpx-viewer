# GPX route viewer

Animates a ride along a 3D terrain map, made to be recorded as an overlay for cycling videos. Load a GPX file from a bike computer (such as a Hammerhead Karoo), GoPro videos, or both. The map can follow the video frame by frame, with speed and elevation shown over it.

Everything runs in your browser.

![Overlay mode: GoPro footage fills the window, with a 3D map of the ride in the top-right corner showing the route in red and the current speed and elevation](docs/screenshot.jpg)

![The app with a GoPro clip loaded: playback, overlay and ride controls on the left, and on the right the video above a 3D map of the ride with the route in red and the current speed and elevation](docs/app.jpg)

<sub>Footage: GoPro's public HERO8 sample from [gopro/gpmf-parser](https://github.com/gopro/gpmf-parser) (Apache-2.0), placed on a made-up ride.</sub>

## Features

- **Ride playback** on Mapbox's 3D terrain, with a marker that follows the ride's own timestamps, so stops and auto-pause don't throw it out of step.
- **GoPro support** (HERO5 and later). It reads the GPS the camera records inside its videos.
- **Video beside the map**: The clip plays above the map and drives it. Play, pause and scrub either one.
- **Automatic sync**: Clips are placed on a ride from the GPS time they recorded, so a GoPro clip lines up with a Karoo ride on its own.
- **Several clips in a row**: Load every chapter of a recording, or several recordings from one ride, and they play as one video in the order they were filmed. The next clip is preloaded, so there's no gap.
- **Sync points for edited videos**: One per cut in your edit, each with its own playback rate for sped-up footage, plus nudge buttons to line things up.
- **Speed and elevation overlay** on the map, in km/h and metres. Elevation comes from the map's terrain model by default, since barometric and GoPro altitudes can drift by tens of metres.
- **Overlay mode**: Hides the controls so the map fills the window, ready to record with OBS or a screen recorder. It can show the GoPro video too: in a corner of the map, or filling the window with the map in a corner.
- **Ride clock time zone**, Saved per ride, so clock times read correctly for rides filmed abroad.

## Getting started

You need [Node.js](https://nodejs.org) 20.12 or later and a [Mapbox access token](https://account.mapbox.com/access-tokens/) (a free account is enough).

```sh
npm install
cp .env.example .env      # then put your token in .env: MAPBOX_TOKEN=pk....
npm run dev
```

Open http://localhost:8080.

Restrict the token to your own URLs in the Mapbox dashboard. It's a public token, and it's included in the built page.

## Using it

### A ride from a GPX file

1. **Load GPX / GoPro** and choose the `.gpx` file.
2. Press **Play**. With **Real-time** on, the ride plays at its real speed; with it off, it runs through one point per frame. Tick **Skip stops** to jump over cafe stops and other pauses of 30 seconds or more.
3. Drag **Position on route** to jump around, and use the **Camera** buttons to zoom, reset or see the whole area.

### GoPro videos on their own

1. **Load GPX / GoPro** and choose one or more `.MP4` files. To choose several, hold Cmd (Ctrl on Windows) or Shift in the file dialog. `.LRV` preview files work too and are much lighter.
2. The GPS from the clips becomes the route, and the video plays above the map, already synced.

With several clips, they play one after another as one video, in the order they were filmed (whatever order you pick them in):

- **Chapters of one recording:** GoPro splits a long recording into files such as GX01**1657**, GX02**1657** and so on. The first two digits count the chapters, and the last four name the recording. The next chapter is preloaded, so there's no gap between them.
- **Separate recordings from the same ride**, such as GX011657 and GX011658: the time between them is skipped, like a cut in an edit.

The camera has to have **GPS switched on and locked**, which can take a few minutes outdoors. A clip filmed before the GPS locked has no usable position, and the app says so.

### A Karoo/Garmin ride with GoPro videos

1. Load the ride's `.gpx` file.
2. In the **Video sync** panel, choose **Add GoPro videos** and select the clips from that ride. You can choose several at once, as above.
3. Each clip is placed on the ride by its own GPS time. If a clip's GPS never locked, it's placed by the camera's clock instead, and the panel asks you to check it.

The Karoo track stays the route, and the clips drive the map.

### An edited video

Editing software usually strips the telemetry, so for a finished edit you tell the app where each cut is. In the **Video sync** panel:

1. **Go to video time** of a cut in your edit.
2. Under **Add a sync point**, fill in the video time (the clock button uses the current one) and the ride clock to show from there. Either type the time, or drag the route slider to the spot and use the pin button.
3. Set **Rate** if that section is sped up (2 means twice as fast), then **Add sync point**.
4. Use the **nudge** buttons to fine-tune whichever point is on screen.

Sync points are saved in your browser for each ride.

### Recording the overlay

1. Set up playback, then press **Overlay** (or **O**). The controls hide, and the map fills the window.
2. Record the window with OBS or a screen recorder, then line the recording up with your edit.

With GoPro videos loaded, you can show the video in overlay mode too, and record the footage and the map in one go. Choose how in the Playback panel:

- **Video in overlay:** Off (the map alone, as above), **In a corner of the map**, or **Fills the window, map in a corner**.
- **Corner** and **Size** (a quarter, a third or half of the window's width) of the box in the corner. Top right keeps it clear of the speed and elevation readout.
- **Mute the video's sound**, if you don't want the camera's audio in the recording.

The video's own controls are hidden in overlay mode so they don't appear in the recording; use the keys below. Screen recording re-encodes the footage, so for the sharpest result in an edited video, record the map alone and combine the two in your editor.

| Key | In overlay mode |
|---|---|
| Space | Play / pause |
| R | Restart |
| V | Change how the video shows: off, in a corner, filling the window |
| H | Show these keys again |
| O or Esc | Leave overlay mode |

## Browser support

Use a recent Chrome or Safari. GoPro's high-quality video modes use HEVC (H.265), which Safari and Chrome on a Mac can usually play and Firefox often can't. If a clip won't play, load its `.LRV` preview instead. The map still works without the video.

## Development

| Command | What it does |
|---|---|
| `npm run dev` | Build in watch mode and serve at http://localhost:8080 with live reload |
| `npm run build` | Production build into `public/build/` |
| `npm run start` | Serve `public/` (after a build) |
| `npm test` | Run the test suite (Vitest) |
| `npm run test:watch` | Re-run the tests on every change |

It's built with Svelte 3, Mapbox GL JS, Carbon Components, and [gopro-telemetry](https://github.com/JuanIrache/gopro-telemetry) with mp4box for reading GoPro files. [CLAUDE.md](CLAUDE.md) describes the architecture, how playback works, and the project's conventions.
