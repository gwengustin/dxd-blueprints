# Virtual refuge

Since 20.12 this repository holds only Create your refuge (v2). v1 (YouTube video) is removed and v4 (In game
parallax, Hollow Knight) moved to [dxd-blueprints-hk](https://github.com/gwengustin/dxd-blueprints-hk); every
address opens v2. The sections below on v1 and v4 are history.

## Context

Virtual refuge is a school prototype (Master, semester 3) to help someone through a panic attack. The person
follows a breathing circle; as their body calms down (biodata from a watch, through SimData), their chosen
refuge — a calm place from a video game, or a picture of their own — and its music appear around the circle.

The feedback is only positive: the refuge and the music never go back. If calm drops, only the guide (circle,
ball, cue, guide sound) becomes more present again.

## Tracks

The app opens on a choice of three tracks (also in the settings, **Version**, for the Android app).

- **YouTube video (v1)**: choose a game video, or any YouTube link, as the refuge, then breathe.
- **Create your refuge (v2)**: the main track. A first-time tutorial (choose a refuge, how it works, calibration,
  symptoms, reminders; **Skip** top right from the calibration on, which it ends early), then a home that is the first frame of the breathing session. The refuge is a game's
  place or a picture of your own with a music; **Face my symptoms** offers small exposure exercises (the symptoms are chosen with ticked boxes: several at once).
  Refuge choice: a search bar, games sorted alphabetically after your own refuges; a game opens a preview
  (`#screen-gameprev`: picture, music, particles) before "Choose this refuge". Reset also on the tutorial's welcome, the
  calibration and the tutorial's steps after it. Reset and the settings' code icon are barely visible (full under the
  mouse) and go back to dim once used: the menu closed, Reset done.
  No game found: once YouTube Music is connected (else its mock "Connect" row, which connects in place, like the
  music screen's services), mock YouTube Music results, videos only (double tap on the search fills "Zelda: Breath of the Wild
  field"); the 1st plays `public/shared/audio/zelda-botw.mp3` (local file, git-ignored); a result opens the picture
  screen with it. Same results in Music → YouTube Music, which also takes a YouTube link (double tap fills
  `xGi23M_5lXg`, which plays that file).
  Works in portrait and landscape: sideways, the circle fits the height, the lists go beside their title and the
  picture's settings beside the circle (`src/v2/create.css`, end of the file).
- **In game parallax (v4)**: Hollow Knight's places drawn in layers (`game.html?parallax`): walk to the bench or
  the hot spring and breathe there; the dizziness exercise takes place at the Howling Cliffs. After Hollow Knight, the
  game choice previews 6 more Hollow Knight refuges; in Face it each symptom (plus "Fear of dying / losing control", v4
  only) offers its Hollow Knight places (a picture only, `public/v4/assets/zones/`, git-ignored), seen full screen when choosing one. Only the Howling Cliffs are drawn yet:
  leaving towards another place says "Monde en cours de développement".
  On the game page the sound buttons are centred at the top as in v2, Reset and the code icon at the top right.

## Technical info

### Running

Node 20.19+ or 22.12+.

```
npm install      # once
npm run dev      # http://localhost:5180 (or double-click start.bat on Windows)
npm run format   # Prettier on every file
```

On a phone (same Wi-Fi), use the `Network:` address shown instead of localhost.
SimData runs alongside: `npm start` in the `datastreamer` folder (WebSocket on port 8081). Without it, the app
plays an embedded scenario.

| URL                                             | What                                                              |
| ----------------------------------------------- | ----------------------------------------------------------------- |
| http://localhost:5180/                          | track choice                                                      |
| http://localhost:5180/#v1                       | YouTube video (v1)                                                |
| http://localhost:5180/#v2                       | Create your refuge (v2)                                           |
| http://localhost:5180/?level=0#v2 … ?level=5#v2 | v2 with a regularity level forced (zoom out from the level below) |
| http://localhost:5180/#v4                       | In game parallax (v4)                                             |
| http://localhost:5180/game.html?parallax        | the v4 game page                                                  |
| http://localhost:5180/design-system.html        | v2 design system                                                  |

Older `#create`, `#parallax` and `#game` links still work.

### Biodata (`src/shared/biodata.js`)

- **Source** (settings): SimData, the embedded scenario (SimData's `panic_attack_recovery` playlist, 4 min by
  default, 1–8 min) or a manual slider (starts in the middle). No EEG.
- **Start of an exercise**: whatever the data says, the visuals (refuge, music, guide, look; not the particles, which follow the state: fewer as calm comes, at most 0.05 back, `PART_TOL`) stay as at
  the start for the first 12 s (≈ 2 breaths of the guide), then rise at most steadily, full 60 s in (`Bio.ramp`).
- **Calm score** (0 = crisis, 1 = calm): HRV coherence 35 %, RMSSD 20 %, heart rate 15 %, breathing rate 10 %,
  tonic EDA drop 10 %, phasic EDA 10 %; everything but coherence smoothed over ~5 s.
- **Validation**: data ignored while moving (`MOVE_G` 0.15 g), 10 s of stillness before it counts, first 3 breaths
  of a session always dark (`DARK_BREATHS`).
- **Progress**: improvement since the worst moment of the session, gated by coherence (0.4 → 0.7); it never goes
  back.

### Feedback (`src/shared/app.js`, same rules in `src/v4/game.js`)

- **Breathing guide**: starts 1.5 breaths/min slower than the measured breathing, then down to 4 s in / 6 s out
  (15 % at most per breath).
- **Refuge and music**: the refuge fades in with progress 0.1 → 0.5 (never in the first 3 s), the music rises
  over 20 s at least; the guide fades out as calm settles and comes back if calm drops.
- **Music outside a session (v2)**: on the home, Face my symptoms and the menus, the refuge's music plays softly
  (volume in the sound buttons); it fades out when a session starts, whose music rises from silence. On
  "I feel good" the session's music goes on into the home, gliding down to its level (no stop and restart).
- **Home → session (v2)**: only the home's texts and buttons fade out; the sound buttons stay and the circle keeps
  the home's line (1 px, white at 60 %) as the breathing guide.
- **Breathing window (v2)**: three channels that only rise, from the 4th breath on: circle size ← breathing rate,
  colour ← HRV coherence + RMSSD, sharpness ← tonic EDA drop. The vignette breathes with the guide. On the home it is always closed (clear area =
  the white circle) until a session is done; a session opens it to the circle's size over 20 s.
- **Particles** (`src/shared/particles.js`): a preset per game (fireflies otherwise), many and fast when tense,
  fewer and slower as calm settles. v2 draws them in a richer look: lighter rain and snow, soft gradient
  snowflakes, bubbles with a rim and a reflection, leaf shapes in autumn tones, soft glows, and depth (near
  flakes, drops and bubbles bigger, faster and clearer than far ones).
- **Regularity zoom (v2)**: the refuge's view widens one level (0–5) per kept reminder; 5 missed in a row bring
  it back to 0, silently.

### Settings panel (`src/shared/settings.js`)

⚙ or the `D` key, the same panel on every page (the landing too): track, four v2 demo tiles (Onboarding: reset to the tutorial; Day 1
and Day 5: the refuge home at regularity level 1 / 5; Long away: back to level 0; a refuge is chosen if there is none),
calibration length, biodata source, sound (guide sound and
music volumes), guide companions (brightness, vibration; flashlight and Glyph lights in the Android app, all off by
default except the Glyph, which starts on its last effect: the strips around the camera), and the live values with their goal (filled during a
breathing session only). In v2 the ⚙ is on every screen, the tutorial included, at the bottom right, and the panel
always ends above it.

### Local media (git-ignored)

The videos and game assets belong to their authors: they are never committed.

```
bash tools/fetch-videos.sh     # v1 game videos → public/v1/videos/, ambiences → public/shared/audio/*.m4a (yt-dlp, ffmpeg)
sh tools/extract-audio.sh      # their sound only → public/shared/audio/<id>.mp3 (v2, v4)
bash tools/copy-v4-assets.sh   # Hollow Knight sprites and UI → public/v4/assets/ (from the local hollow-knight-js folder)
python tools/make-parallax.py "<Parallax folder>"   # v4 places in layers (Pillow, NumPy)
```

Without them, v1 plays YouTube and the game page uses a placeholder figure. The games' photos
(`public/shared/games/<id>.jpg`) are in the repo. Hollow Knight © Team Cherry, sprites from hollow-knight-js by
TinTinWinata, for this school project only.

### Android app (debug)

Needs Android Studio (Capacitor; the app embeds the built site, local media included).

```
npm run android:install  # build and install on the phone over USB, without Android Studio
npm run android          # or: build, copy into android/, open Android Studio → Run
npm run android:sync     # after a change, if Android Studio is already open
```

- On the phone, once: tap **Build number** 7 times, then turn on **USB debugging**.
- App icon: the breathing circle on black, a vector adaptive icon (`res/drawable/ic_launcher_foreground.xml`, also the
  themed icon); the same drawing is the site's favicon (`public/icon.svg`).
- SimData is looked for on the PC that built the app (`SIMDATA_HOST=192.168.x.x` overrides it, also changeable in
  the settings). On Android 17+, allow **local network access** at first launch.
- **Home screen widget** "Go to my refuge" (`BreatheWidget.java`, `res/layout/breathe_widget.xml`), as the v2 home's
  circle: a whole circle (1 dp, white at 60 %), the chosen refuge darkened, clear inside it and fading out towards
  the edges (framed as on the home: the page sends it when the v2 home opens, `WidgetPlugin.setRefuge`,
  `syncWidget` in `src/v2/create.js`), and the refuge's particles in a neutral loop, not driven by the biodata
  (animated vectors `res/drawable/widget_fx_<preset>.xml`, written by `node tools/make-widget-particles.mjs`).
  2 × 2 at first, resizable from 1 × 1: it fits the smaller side, the label scales with it and is left out below
  90 dp. A tap opens the tutorial's welcome if it is not done yet, otherwise the v2 refuge home with its "Start
  breathing" (`breathe` event; the session is not started). Add it with a long press on the home screen → Widgets →
  Virtual refuge; its picture there is only the circle (`breathe_widget_preview.xml`, not the app icon's ball).
- **Glyph lights** (Nothing phone, [Glyph SDK](https://github.com/Nothing-Developer-Programme/Glyph-Developer-Kit)
  in `android/app/libs/`): three effects following the breathing. They need Glyph debug mode (48 h, phone
  plugged in): `adb shell settings put global nt_glyph_interface_debug_enable 1`.
- **Vibration** (guide companion): a short pulse when the inhale starts; at the start of the exhale, two short taps
  in v1, a longer, steady and lighter vibration in v2 (0.9 s at about 25 % strength, one level so it is not jerky,
  `VibePlugin.java`; one buzz shorter than the inhale's on a phone whose motor cannot set its strength).

### Files

- `index.html`, `src/main.js`: page shell, landing, router, Reset and quick controls
- `src/shared/`: what the tracks share: `app.js` (breathing screen), `biodata.js`, `settings.js`, `ambience.js`
  (generated guide sounds; `sounds/*.scene.json` made with [blueprint-sound](https://www.npmjs.com/package/blueprint-sound)),
  `companion.js`, `particles.js`, `symptoms.js`, `worlds.js` (game refuges), `style.css`
- `src/v1/`, `src/v2/`, `src/v4/`: each track's code, screens and styles (`game.html` at the root for v4)
- `design-system.html`, `src/design/`: the v2 design system (uses the app's own stylesheets)
- `design.md`: design rules for the game page
- `tools/`: media scripts; `android/`, `capacitor.config.json`: Android app

### Production build

```
npm run build    # dist/: static site, works from a subfolder
npm run preview  # test the build locally
```

On HTTPS, the SimData address must use `wss://`.

### Public site (v2 only)

`demo-v2` branch → GitHub Pages (`.github/workflows/public.yml`): only Create your refuge (v2), always opened
directly. v1 (the game videos) and v4 (the Hollow Knight game, `game.html`) are left out of the build, and so are
the local media (`public/v1/`, `public/v4/`, `public/shared/audio/`): the game refuges have no game music there.

```
npm run build:public            # dist/: the public site
git push origin dev:demo-v2     # publish: the workflow builds and deploys it
```
