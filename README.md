# Breather

Web prototype of the Breather: choose a refuge, follow the breathing circle, and watch the refuge and its music
appear as the crisis stabilises (SimData biodata, or a simulation).

## How it works

1. Choose a refuge on the tiles: Hollow Knight, Life is Strange, Minecraft, Outer Wilds, The Long Dark or Firewatch.
   At the bottom, **YouTube link** takes any YouTube video, with a start and end time and a framing of what sits
   at the centre of the circle.
2. Press **Breathe**: the exercise starts straight away (the selected refuge's video is preloaded while you choose: played muted in the hidden breathing screen until it buffers, then paused at the start of its excerpt). Until that video has buffered, the button is dimmed with a small
   loader; it becomes available anyway if the video cannot play or after 10 s, so nobody is ever locked out.
   **Finish** brings you back to the refuge choice.
3. Follow the ball around the circle: up the left side to breathe in, down the right side to breathe out.
   A generated guide sound follows it, one per refuge (cave, warm pad, campfire, blizzard, pines…;
   wind in the trees for your own video). The guide adapts: it starts about 25 % slower than the person's breathing
   (measured from SimData's respiration phase, or simulated at about 19 breaths/min), then slows down cycle
   after cycle, by at most 15 % per cycle, towards the target durations, with a longer exhale. The inhale arc
   is shorter than the exhale arc, in proportion to the target durations.
4. As the crisis stabilises, the refuge fades in from the centre of the circle outwards, its music rises and the breathing guide
   fades out. Feedback is positive only: a refuge once gained stays visible; if calm drops,
   only the guide comes back to lead the breathing. Stabilisation comes from SimData (calm index and HRV coherence) or, without
   it, from a simulation of about 2 minutes.

The settings panel (⚙, or the `D` key) sets the biodata source, the target inhale and exhale durations, the breath volume
and the video framing, and shows live values.

## Requirements

Node 20.19+ or 22.12+ (`node -v`).

## Development (live reload)

```
npm install      # once
npm run dev      # http://localhost:5180, opens automatically
```

On Windows, double-clicking `start.bat` does both.
Every saved file reloads the page (CSS updates without a reload).
The `Network: http://192.168.x.x:5180` line is the address to open on a phone (same Wi-Fi network).

SimData must run alongside: in the `datastreamer` folder, `npm start` (WebSocket on port 8081).

## Files

- `index.html`: the two screens (refuge choice, Breather)
- `src/main.js`: logic (refuges and tiles, breathing, SimData, framing)
- `src/ambience.js`: breathing guide sounds, one preset per refuge (original compositions, no music from the games):
  soft pads, wind, foliage and fire textures that swell on the inhale and relax on the exhale. Presets are balanced
  to the same loudness so that they blend with the video's own sound.
- `src/style.css`: styles

## Production build

```
npm run build    # creates dist/: a static site to upload as is
npm run preview  # tests the build locally
```

Paths are relative, so the site also works from a subfolder (GitHub Pages, school server…).
On an HTTPS site, the SimData address must use `wss://`, otherwise the page falls back to the simulation.
