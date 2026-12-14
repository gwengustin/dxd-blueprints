# Virtual refuge

Web prototype of Virtual refuge: follow a breathing circle while your chosen refuge and its music appear as the
crisis settles.

## How it works

1. **Choose a refuge**: a game video tile, or your own YouTube link (excerpt and framing adjustable).
2. **Breathe** starts the exercise. The button waits for the video to buffer (loader, 10 s at most).
3. **Follow the ball**: up the left side to inhale, down the right to exhale, with a generated guide sound
   per refuge that fades in gently. The pace starts slightly slower than yours and slows down towards the target durations.
4. **As you calm down**, the refuge fades in (never in the first 3 s), its music rises slowly (20 s at least)
   while the guide sound steps back under it, and the guide fades out; once calm has fully come back, the circle disappears. Progress never goes back:
   if calm drops, only the guide comes back (but not the "Breathe in / out" text inside the circle, once calm has come back).
   Dragging sideways looks a little to the left or right of the refuge.
5. **Finish** fades the screen and the sound to black together, then goes back to the refuge choice.

Works upright or sideways: in landscape on a phone or tablet, the refuge fills the screen, with the game tiles
on the left and the YouTube link on the right of the refuge choice.

SimData data used (WebSocket), watch data only (no EEG, `calm_index` is ignored), with a ~2 min simulation as fallback.
The calm score (0 = crisis, 1 = calm) mixes:

- `biometrics.hrv.coherence`: HRV coherence, live feedback (35 %)
- `biometrics.hrv.rmssd` (20 %), `biometrics.hrv.bpm` (15 %): trend, smoothed over ~5 s
- `biometrics.respiration.phase`: inhale / exhale, to measure the breathing pace and rate (10 %, slower = calmer)
- `biometrics.eda.tonic` (10 %, drop from the session peak) and `biometrics.eda.phasic` (10 %, fewer sweat bursts = calmer)
- `states.artifact_flag` (and `biometrics.watch.accel_g` if sent): movement, the data is ignored;
  the score must hold 10 s without movement to count (it is averaged over those 10 s)
- `biometrics.watch.skin_temp`, `states.state_name`: shown in the settings panel only

Settings panel (⚙ or the `D` key): biodata source, target durations, guide sound volume and timing,
**brightness** that follows the breathing, **vibration** at each breath and, in the Android app, the
**flashlight** and the **Glyph** lights of a Nothing phone following the breathing (all off by default), framing.

## Local videos

The game refuges play `public/videos/<refuge id>.mp4` when it exists, YouTube otherwise. These copies
are git-ignored (the videos belong to their authors): fetch them once with `bash tools/fetch-videos.sh`
(needs `yt-dlp` and `ffmpeg`, e.g. `winget install yt-dlp.yt-dlp Gyan.FFmpeg`).
Their sound is brought to the same loudness (-23 LUFS): the original videos differ by more than 20 dB.

## Running

Node 20.19+ or 22.12+.

```
npm install      # once
npm run dev      # http://localhost:5180 (or double-click start.bat on Windows)
npm run format   # Prettier on every file
```

On a phone, open the `Network:` address shown (same Wi-Fi).
SimData runs alongside: `npm start` in the `datastreamer` folder (WebSocket on port 8081).

## Android app (debug)

Needs Android Studio. The app embeds the built site, local videos included.

```
npm run android:install  # build and install on the phone over USB, without Android Studio
npm run android          # or: build, copy into android/, open Android Studio → Run
npm run android:sync     # after a change, if Android Studio is already open
```

On the phone, once: Settings → About phone → tap **Build number** 7 times, then Developer options →
**USB debugging** on; plug it in and accept the prompt.

In the app, SimData is looked for on the PC that built it (its local network address, chosen at build
time; `SIMDATA_HOST=192.168.x.x` overrides it). The phone must be on the same network; the address
can also be changed in the settings. On Android 17+, allow **local network access** when the app asks at first
launch: without it, the app cannot reach the PC. Brightness uses the real screen brightness (restored on Finish).
The flashlight option shows up on Android 13+ when the flashlight's strength can be set (otherwise it would blink).
The Glyph and the flashlight glide smoothly to each level on the phone itself (`SmoothLight`).

### Glyph lights (Nothing phone)

In the settings (Android app only), one effect or **No Glyph**, fading with the guide as calm settles:

- **The C strip fills with the breathing**: the C strip (20 LEDs) fills up on the inhale and empties on the exhale
- **Every light glows with the breathing**: every Glyph LED glows up on the inhale and fades on the exhale
- **The strips fill one after the other, around the camera**: on the inhale the B, C then A strips light up
  LED after LED, going round the camera clockwise from the bottom; they empty back on the exhale. It always goes
  all the way round (more slowly as the breathing slows down); only its brightness fades with the guide

They use Nothing's
[Glyph SDK](https://github.com/Nothing-Developer-Programme/Glyph-Developer-Kit) (`android/app/libs/`) with
its test key, so Glyph debug mode must be on (it lasts 48 h, then run it again), phone plugged in:

```
adb shell settings put global nt_glyph_interface_debug_enable 1
```

On Windows, `adb` is in `%LOCALAPPDATA%\Android\Sdk\platform-tools\`. The lights only work while the app is on
screen. The glow and the strips around the camera need a Phone (3a) / (3a) Pro; other models use the C strip.

## Files

- `index.html`: the two screens (refuge choice, breathing)
- `src/main.js`: refuges, breathing guide, SimData, framing
- `src/ambience.js`: generated guide sounds, one preset per refuge
- `src/companion.js`: brightness, vibration and Glyph lights that accompany the guide
- `android/app/src/main/java/…/`: the app's own native plugins (`BrightnessPlugin`, `GlyphPlugin`, `TorchPlugin`, `SmoothLight`)
- `tools/fetch-videos.sh`: downloads the local video copies
- `capacitor.config.json`, `android/`: Android app (Capacitor)
- `src/style.css`: styles

## Production build

```
npm run build    # dist/: static site, works from a subfolder
npm run preview  # test the build locally
```

On HTTPS, the SimData address must use `wss://`.
