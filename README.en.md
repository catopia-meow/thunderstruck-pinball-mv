# Pinball Thunder · 霹雳弹珠台

[简体中文](README.md)　·　[Credits](CREDITS.md)　·　[Still gallery](index.html)

**One steel ball wakes up a whole city.** The guitar lights the cabinet row by row. A shout fires the ball down a red rail. By the time it gets through the tunnel, the speakers have grown into city blocks.

[![A steel ball crosses the drum between two faces in profile](stills/cover.jpg)](stills/cover.jpg)

An unofficial animated music video for AC/DC’s *Thunderstruck*. **4:53 · 1920 × 1080 · 60 fps · 17,580 frames.** This repository contains the silent Three.js project, vector art, lettering and stills. It excludes the recording, lyrics, subtitles and finished video.

## Open the cabinet

Download the repository as a ZIP, extract it and open [index.html](index.html) in a browser. The gallery runs offline without a build step. Choose **ENGLISH** at the top right. Use **← →** to move through ten shots. Click the main image for full resolution or the filename to read the scene code.

| [F01798 · Launch](film/src/stages/launch.js) | [F06731 · City limits](film/src/stages/entry.js) | [F12490 · One floor higher](film/src/stages/tower.js) |
| --- | --- | --- |
| [![Ball leaving the plunger on a red rail](stills/f1798.jpg)](stills/f1798.jpg) | [![Ball racing toward a bridge](stills/f6731.jpg)](stills/f6731.jpg) | [![The stairway loops back on itself](stills/f12490.jpg)](stills/f12490.jpg) |

### Five hits in 0.9 seconds

Choose shot 03, click **Find the ball** and press **1–5** to follow the contacts. Left, right, up, then back the way it came.

| [C · 04336](stills/f4336.jpg) | [E · 04350](stills/f4350.jpg) | [A · 04364](stills/f4364.jpg) | [E · 04377](stills/f4377.jpg) | [C · 04390](stills/f4390.jpg) |
| --- | --- | --- | --- | --- |
| ![Left](stills/f4336.jpg) | ![Right](stills/f4350.jpg) | ![Top](stills/f4364.jpg) | ![Right](stills/f4377.jpg) | ![Left](stills/f4390.jpg) |

Each leg takes 14 frames on the way out and 13 on the way back. A bumper takes 20 frames to retract, so the next one fires while the previous ring is still out. The camera holds still to let you see the change in speed. [Five contact points and frame numbers](film/src/plays.js#L202-L204) set the rhythm. The [trajectory solver](film/src/rally.js) works backwards from each pair of contacts to find a launch velocity that accounts for slope and drag.

## Render three stills

Use Node.js 20 or newer, npm and FFmpeg on your PATH. The optional MP4 export requires FFmpeg with libx264. Rendering uses Chromium’s SwiftShader by default.

```sh
cd film
npm ci
npx playwright install chromium --only-shell
npm run render -- --frames 14452,4336,6731 --height 540 --samples 1 --out out/stills
```

The three PNGs appear in `film/out/stills/`. These are single-sample previews at 960 × 540. The gallery stills come from the 1080p film. The renderer skips existing frames, so pick a new output directory when comparing changes.

**Step through a scene.** Run `npm run preview` in `film/` and open [F14452](http://127.0.0.1:8173/?f=14452&h=540&n=1). The URL sets the frame (`f`), height (`h`) and sample count (`n`). Press Space to play or pause. The arrow keys move by one frame, or ten with Shift. Preview speed depends on your machine.

**Export the rally.** Run both commands in `film/`. Frame numbers start at zero and the end is exclusive. You get 55 frames, from F04336 through F04390.

```sh
npm run render -- --from 4336 --to 4391 --height 360 --samples 1 --out out/rally
npm run encode -- --frames out/rally --from 4336 --to 4391 --mbps 12 --out out/rally.mp4
```

## Under the glass

| Part | Where to look |
| --- | --- |
| Plunger, flippers and rails | The [playfield plan](film/src/plan.js) uses ball diameters as units. The [rallies](film/src/plays.js) and [printed playfield](film/assets/2d/playfield/playfield.svg) share that layout. |
| Relay and duet | A [turntable](film/src/stages/relay.js) trades one ball for another. A [trophy](film/src/stages/faces.js) becomes two faces in profile. The [edit list](film/src/edl.js) controls the cuts. |
| Ink and lettering | Follow the four flat colors in the [BANG artwork](film/assets/2d/words/bang.svg) through [color separation](film/src/art.js) to the [halftone shaders](film/src/world-shaders.js). The gallery uses [Pinball Press](type/PinballPress.ttf), with [glyph paths](type/press.json) included. |
