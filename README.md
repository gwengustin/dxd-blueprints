# Virtual refuge

Web prototype of Virtual refuge: follow a breathing circle while your chosen refuge and its music appear as the
crisis settles.

## Three tracks

The app opens on a choice of three tracks (the address keeps it: `#v1`, `#v2`, `#v4`, `#v4/hk`). The settings
panel (⚙) also changes it (**Version**, first row; on every page, the game page included): the Android app has no
address bar.

- **YouTube video (v1)**: the refuge choice below (game videos or a YouTube link), then the breathing.
- **Create your refuge (v2)**: at first only the breathing arcs (with their gaps) on black, a soft glowing "+" and
  the label "Define virtual refuge" (it reads "Guided breathing" once a refuge is set). Both labels follow the
  inside of the circle's edge from ~11 o'clock, where the exhale arc starts; once a refuge is set, "Change
  refuge" follows the outside of the edge at 4 o'clock and opens the refuge choice (like holding the circle).
  - "+" → **What is your refuge?**: one screen of circles, two per row. The existing refuges are the prefilled
    games' places (City of Tears with Quirrel in place of the Hollow Knight cave), photo `public/shared/games/<id>.jpg`
    (in the repo: Gwen's screenshots for Hollow Knight, a frame of the game's local video otherwise; replace a
    file to change it). A tap saves it at once, with no settings: the game's own music (the sound of its local
    recording `public/shared/audio/<id>.mp3`, City of Tears `hk-city.mp3`, git-ignored) and its preset particles.
    The first circle, **Create your own**, opens the picture screen below. The current refuge has a white edge.
    The video option is gone (a video refuge saved before still plays; its screens stay in the code).
  - **Tutorial (first time only)**: welcome → refuge → calibration → How it works → symptoms → reminders →
    home. Done once (`breather.tutorial.mine`, set by the reminders' **Done**, cleared by Reset). **Welcome**
    (`#screen-welcome`, shown by `openRefugeHome` while there is no refuge and no tutorial done): black with
    fireflies all over (`#welcome-fx`), one big title in the middle ("This app is your virtual refuge. Come back whenever you want."), **Choose my refuge**. The calibration comes right after the refuge, so
    the resting values are read before the person learns to slow down. **How it works** (2 steps, Next / Back,
    create.js `explainShow`; title, then a live demo circle, then one text style): 1 the feedback, the refuge's
    picture in the circle, one sign (line) at a time: size = breathing, colour = heart coherence, sharpness =
    skin (EDA), particles; only the shown sign plays, on a 4 s loop that starts over (colours from black and white), the rest still and clear (largest circle, colours, sharp, no particles, no ball), Next
    goes to the next line then to step 2, a tap on a line shows it again, "Advanced info" under the lines opens `#explain-info` (popup on what each sign measures; back or Close shuts it), the lines centred between the scale and the button, no page dots; under the circle `#explain-scale` (stressed left, calm right, words per sign in `EX_SCALE`) with a ball following the loop; the particles (`#explain-fx`) spread beyond the demo, twice as dense, extra ones fading in 0.25 s (`fade` option of `fxPreview`); calibration and demo use the chosen refuge's particles (`tutorialParticles`); 2 "When it gets hard, you can
    breathe in a safe place, guided by light and sound", the circle alone, ball and Breathe in / out with the
    breathing sound, chosen there by chips under "A sound to go with you" (`breather.voice.mine`, used by the session first,
    replaced when a picture refuge is saved) → symptoms. After the tutorial, the settings panel (⚙, on the refuge
    home) has **How it works** and **Reminders** (`#refuge-links`, `T.refugeLinks`): both open again and return home. **Calibration** ("Calibration · Breathe calmly and normally. We need to know your usual state.", text and progress line in the middle of the screen, the refuge in full as How it works left it, no circle shown (`#cal-guide` kept at opacity 0 for the ending's vignette), the refuge's particles over the whole screen (`#cal-fx`), its
    music softly; also for picture refuges) with the breathing circle at its starting size, its ball following the
    person's own breathing (`Bio.breathNow`, no guide) and "Breathe in" / "Breathe out" along the arcs as in a
    session, the one under way bright, following that same breath (`#cal-cues`). The arcs and cues are split as
    the person's own inhale / exhale (`inShare`, kept within 20–80 %), not the guide's 4 s / 6 s, so the ball
    keeps the same speed on both (`drawCalArcs`). The ball moves as in a session: eased along each arc and
    through the gaps, where it fades out (no jump from one arc to the next); a phase measured early is caught up
    smoothly. At the end, no black: the texts, ball and cues fade out with the music while the refuge takes the
    home's look (dimmer, greyer, blurred, its dark vignette around the circle, `#screen-calibrate.ending`) and the
    arcs go back to the guide's split → in the tutorial, the symptoms screen (one instruction, "To face panic attacks better, you can do small
    exercises. What are your symptoms?", **Next**; later changed from the exercises with **Save**) → the reminders
    (`#screen-reminders`: every day / 3 times a week / once a week, and a time (`<input type="time">`, 20:00 by
    default); saved as `breather.reminders.mine` {every, time}, no notification sent yet) → home; otherwise
    the refuge home opens as it was left, its buttons and labels fading in
    (as after a session; no exercise starts on its own).
  - **Create your own** (picture and music): a picture from the phone, framed like a video: shown in the circle with the rest
    of it dimmed around, drag to move it, pinch to zoom (mouse wheel on a computer), a tap on the circle
    chooses another one; the framing is kept for the refuge home and the breathing screen. Then a music source: Spotify,
    Apple Music, YouTube Music, Tidal, Deezer (a "Connect your … account" step, then a search field:
    **mock-ups**, nothing is connected; a double tap on the field searches "hollow knight" and lists the
    soundtrack; only City of Tears plays, from the local `public/shared/audio/hk-city.mp3`), a file on this phone (plays for real,
    kept until the page reloads), calm sounds of the app (the guide's ambience) or no music → **Save** →
    back to the circle (no calibration). The breathing screen shows the picture instead of a video; a music
    file rises with calm like a video's sound.
    Layout (Gwen 17.12), top to bottom: **Music** (and its volume) with the hint (drag, pinch, tap) under it, the
    picture's circle, then **Particles** and **Breathing sound** (all shown from the start, even before a picture); **Save** at the top right (on the back arrow's line); the area around the circle darkened
    (86 %) so that they read clearly. Breathing sound = the guide's sound for this refuge, one chip per
    sound of `src/shared/ambience.js` (wind by default, then cave, spring, dusk, meadow, campfire, snow, forest, reef,
    aurora). Own refuges: several, each with a name (`#pic-name`, "Your refuge" by default), listed in `breather.own.mine`; the chosen one is `breather.pic.mine` (with `ownId`). Saved as `voice` in `breather.pic.mine` and used by the session (a game refuge keeps its game's sound).
    Once a picture is set, a **play / pause** button in the middle of the circle runs the preview: the guide's ball
    goes round the arcs over a slow breath (10 s, split as the arcs), with the breathing sound and the chosen music
    (60 % of its volume, rising over 4 s); tapping a breathing sound picks it and starts the preview; leaving the
    screen stops it. Under the breathing sound and under Music, a **volume bar** each: they are the settings'
    breathing sound and music volumes (the same as the panel's sliders and the breathing screen's quick controls).
  - (no longer offered) **A video**: YouTube link → **Next** → excerpt (two handles: start and end of
    the loop) and framing by touch: drag the video to move it, pinch to zoom (mouse wheel on a computer),
    previewed in the circle with the rest of the video dimmed around it, as on the breathing screen (a loader
    turns until it shows) → **Save** → **calibration**: the refuge in full with its sound, "Breathe normally,
    calmly" for 1 min (shorter in the settings, for testing) → back to the circle. With SimData the resting
    values are saved (not used yet).
  - **Home = start of the exercise** (Gwen 17.12, `#refuge-circle.start-look`): once a refuge is set, the circle
    is already at the breathing screen's starting size (`WIN_MIN` 0.55), only its centre is clear, and the refuge
    is dim, grey and blurred (at most the exercise's start; a crisis makes it greyer). A tap then only fades the
    labels and buttons out (0.8 s); a picture refuge is on the breathing screen from its first frame (no black).
    The circle reads **Start breathing**, centred in its middle (where the exercise's cue will be).
    Without a refuge it reads **Define virtual refuge** the same way (no "+", no label on the edge).
    The home is the breathing screen's first frame exactly: same picture framing (`fitCircle` at the guide's full
    size), same grey and blur, same darkness (60 %), same vignette (`homeVignette`, `circleVignette` at edges 0: clear inside the circle, then a short falloff to 95 % black (lighter and longer as the circle opens),
    16 eased stops, over 0.85 × the distance to the farthest corner), on black. The grey and blur are applied to the picture / video only (`setWorldFilter`), not to the
    vignette: a blurred vignette let the picture glow along the screen's sides. Entering and **I feel good** have no black and no flash.
  - **Home ↔ session look** (`homeLook` in `src/v2/create.js`, `applyLook` / `SAT0` in `src/shared/app.js`):
    saturation `SAT0` (0.4) → 1; home size = `Bio.win.size` of the launch reading (both ways); session
    `Bio.start(now, false, init)` from the home look, held for `DARK_BREATHS`, one settle down to −`SETTLE_DROP`
    (0.15), then rising only. `endLook` kept by the home until reload.
  - **UI apart from the visual** (Gwen 17.12): once a refuge is set, the refuge is changed from a chip at the
    top (**Refuge**, its photo; next to the sound and settings buttons) instead of "Change refuge" on the circle,
    and the symptoms from **Face my symptoms** at the bottom: their own section lists the chosen symptoms with
    their exercise (a tap opens it, then **Breathe**) and **Change my symptoms**. It opens over the refuge
    home itself: the rest of the home fades out and the vignette closes in around the circle into a dark
    background (`#face-veil`), the same under the list and the exercises; Back opens it again. The small
    symptom circles around the big one are no longer shown in Create your refuge.
    No back arrow on this home (go back through the URL); the top items (Refuge, Reset, ⚙, sound buttons) share
    one line.
  - The circle then plays the refuge (what the breathing circle will show) and a tap starts the breathing
    session with it: the dimming around it darkens to black and its clear centre closes (1.6 s), the rest of
    the interface fades out and only the arcs stay, so that the exercise follows from black without a cut.
    Holding it changes the video. **I feel good** comes back here.
  - A small circle under the big one, "My symptoms" (its caption at the bottom, drifting a little around its
    place), chooses the symptoms to work on (_Which
    symptoms do you want to work on?_): the same list as the game page (`src/shared/symptoms.js`), as many as wanted
    (a tap chooses one, a soft glowing dot shows it, a second tap takes it out), with the doctor's warning.
    Each one becomes a small circle, its short name curved along the inside of its edge (at the top or at the
    bottom, in turn), with no black background (only its edge over the video), that drifts slowly over the page
    like a firefly (`src/v2/fireflies.js`): half of them above the big circle, half under it, each staying in its
    half; around the big circle and its labels, never over them, the top buttons or each other (measured on
    every frame, as the big circle's size follows the biodata: one it grows into is kept outside and bounces
    off slowly), its warm glow coming and going; it stops under the pointer so that it can be tapped (and only
    moves aside, without wandering, with reduced motion). Tapping one shows its exercise over the refuge (an interoceptive exposure: spin
    on a chair, breathe through a straw…) on that dark background, without the breathing circle (the exercise and what to do after it in one paragraph, the
    doctor's warning at the bottom of the page). **Breathe** then starts the
    breathing session in the refuge (the vignette opens again into the session's start), Back returns to the
    symptoms.
- The big circle is the breathing circle: same size and place (centre of the screen) on every screen, the
  settings go under it (beside it in landscape).
- **In game parallax (v4)**: a game choice (one game per screen), where Hollow Knight is drawn in parallax: its
  tile shows the Hot Spring scene at the fountain and opens its own game page (`game.html?parallax`, see below);
  the other games' "Save as refuge" is greyed. The former **In game** track (the same page with the games' videos
  as places) was removed on 17.12 (Gwen): videos are only used by v1 now; old `#game` links open this track.
- Hot Spring comes first on the v1 tiles.

## How it works (v1)

1. **Choose a refuge**: a game video tile, or your own YouTube link (excerpt and framing adjustable).
2. **Breathe** starts the exercise. The button waits for the video to buffer (loader, 10 s at most).
3. **Follow the ball**: up the left side to inhale, down the right to exhale, with a generated guide sound
   per refuge that fades in gently. The pace starts slightly slower than yours and slows down towards the target durations.
4. **As you calm down**, the refuge fades in (never in the first 3 s), its music rises slowly (20 s at least)
   while the guide sound steps back under it, and the guide fades out; once calm has fully come back, the circle disappears. Progress never goes back:
   if calm drops, only the guide comes back (but not the "Breathe in / out" text inside the circle, once calm has come back).
   Dragging sideways looks a little to the left or right of the refuge.
5. **I feel good** (the session's end button) fades the screen and the sound to black together, then goes back to the refuge choice.

Works upright or sideways: in landscape on a phone or tablet, the refuge fills the screen, with the game tiles
on the left and the YouTube link on the right of the refuge choice.

## Rules (data in → feedback out)

The same everywhere (breathing screen and game page): all values are constants in `src/shared/biodata.js`, except
the feedback levels (`src/shared/app.js`, same rules in `src/v4/game.js`).

### Input data (SimData WebSocket, watch only)

- No EEG: `states.calm_index` is ignored
- Calm score, 0 = crisis, 1 = calm (`W`):
  - HRV coherence: 35 %, live (0.1 → 0.8)
  - RMSSD: 20 % (15 → 55 ms)
  - Heart rate: 15 % (115 → 75 bpm)
  - Breathing rate: 10 % (20 → 7 /min), measured from `respiration.phase` cycles
  - Tonic EDA: 10 %, drop from the session peak (0 → 30 % of the peak)
  - Phasic EDA: 10 % (1 → 0 µS, fewer sweat bursts = calmer)
- Everything but coherence is smoothed over ~5 s
- Shown in the settings panel only: skin temperature (`watch.skin_temp`), `state_name`

### Simulation (no SimData)

Used when SimData is not running, or when **Embedded scenario** is chosen in the settings. It follows SimData's
`panic_attack_recovery` playlist (`datastreamer/assets/playlists`), with keyframes every 5 s taken from its
recordings `panic_1…5` (`SIM_KEYS`, including its 3 movement moments, `SIM_MOVES`), and goes through exactly
the same rules as SimData:

| Phase               | SimData | Share   | Coherence   | Heart rate   | Breathing    |
| ------------------- | ------- | ------- | ----------- | ------------ | ------------ |
| 1. Rising anxiety   | 30 s    | 12.5 %  | 0.32 → 0.18 | 81 → 111 bpm | 15 → 26 /min |
| 2. Panic peak       | 45 s    | 18.75 % | ~0.11       | ~123 bpm     | ~28 /min     |
| 3. Guided breathing | 60 s    | 25 %    | 0.12 → 0.54 | 125 → 85 bpm | 27 → 6 /min  |
| 4. Back to calm     | 45 s    | 18.75 % | 0.56 → 0.80 | ~78 bpm      | 6 /min       |
| 5. Stable calm      | 60 s    | 25 %    | ~0.82       | ~71 bpm      | 6 /min       |

- Length: 4 min by default, 1 to 8 min in the settings (`simMin`); each phase keeps its share
- **In crisis** (settings, with the embedded scenario, on by default): off, the launch checks read the
  scenario's stable-calm values (no crisis, the calm path opens); the sessions still follow the scenario from
  its start
- The simulated breathing keeps its real rate (only the course is stretched): below ~2 min, the 10 s
  validation and the first 3 breaths take a larger part of the session

### Validation

- Movement: `artifact_flag` or `watch.accel_g` > 0.15 g (`MOVE_G`) → data ignored, timer reset
- Stability: 10 s without movement before the score counts, averaged over 10 s (`STAB_WINDOW`)
- First 3 breaths of a session always dark (`DARK_BREATHS`): baseline, is it getting worse or better?

### Launch check (crisis or not)

- Refuge home (Create your refuge, 17.12): no launch check any more. The home shows at once and follows the
  biodata read live (see "Refuge home"); only the symptoms' circles arrive 2.5 s later. The rest of this
  section is the game page's bench.
- At the bench's fountain, 8 s of biodata are read
- State = the calm score averaged over that time, without tonic EDA (its drop from the session peak means
  nothing yet) and without the progress rules below (which keep calm at 0 at the start of every session)
- Crisis if the state is under 0.5 (`CRISIS`, strong stress included: the embedded panic scenario's peak
  ≈ 0.23, SimData's "Cognitive Stress / Overload" ≈ 0.35–0.42, "Baseline / Neutral" ≈ 0.7): straight into a breathing session (its end button reads
  **I feel good**, as always); otherwise the calm path
- The simulation (SimData's panic scenario) counts as a crisis, unless **In crisis** is off; the
  manual slider gives the state directly;
  no data (movement the whole time) = no crisis
- On the refuge home, a loader turns in the circle meanwhile, only for a video refuge (a picture has nothing to
  load: the place shows, and the small circles simply appear once calm is confirmed)
- While it runs, nothing shows but the place: no text, no arrows, and the place is darker (`CHECK_DARK`, stronger
  vignette), with only its breathing light; once decided, the darkness lifts as the place's text and the arrows fade in

### Score → progress

- Gain = improvement since the worst moment of the session (worst capped at 0.5, `CALM_REF`)
- Glow: up to 0.35 from improvement alone (`GLOW`, 0.35 × gain^0.35)
- Full: gain × coherence gate, 10 s mean coherence 0.4 → 0.7 (`COH_MIN`, `COH_FULL`)
- Target = max(glow, full)
- Calm (current state): rises at most 0.1/s, falls at most 0.25/s
- Progress = highest calm so far: never goes back

### Feedback

- Refuge video: opacity 0 → 1 for progress 0.1 → 0.5, never in the first 3 s (`VIDEO_DELAY`)
- Vignette: opens for progress 0.1 → 0.8
- Vignette breathing: opens on the inhale, closes on the exhale, ±0.175 (`VIGNETTE_BREATH` = 0.35)
- Music: 0 → 100 % for progress 0.05 → 0.9, at most 5 %/s (`MUSIC_RISE`, ≥ 20 s)
- Guide sound: lowered by up to 60 % under the full music (`MUSIC_DUCK`)
- Guide (circle, sound, brightness, Glyph): fades to 15 % for calm 0.35 → 1
- Circle: disappears for calm 0.85 → 0.95, comes back if calm drops
- "Breathe in / out" text: disappears for progress 0.5 → 0.9, never comes back

### Breathing window (Create your refuge)

Three channels, each 0 → 1 and only ever rising (`Bio.win`, `src/shared/biodata.js`), from the 4th breath on:
- Circle size ← breathing rate: 20 /min → 55 % of its size (`WIN_MIN`), 6 /min → full size
- Colour (saturation of the refuge) ← 10 s mean HRV coherence 0.3 → 0.7 (60 %) + RMSSD 15 → 55 ms (40 %)
- Sharpness (blur `WIN_BLUR` 8 px × (1 − sharp)², around the circle only) ← drop of the tonic EDA from the
  session's peak, full at −30 %; a phasic EDA peak (above 0.8) pauses it, it moves again after 10 s without a peak
- Each channel is smoothed over ~12 s (`updateWindow`)
- The vignette breathes with the guide: opens on the inhale, closes on the exhale (`VIGNETTE_BREATH` 0.35)

### Refuge home (Create your refuge)

- **Regularity zoom** (picture refuges, `create.js`): the framing set on the picture screen is the view of a regular
  practice. Levels 0 → 5 (×1.8 → ×1, `levelZoom`): one level per kept appointment (a reminder, kept by a session
  before the next one; once per appointment); 5 missed in a row = level 0, silently. State: `breather.regState.mine`
  {level, miss, next, done}. Opening the home zooms out (4 s) from the last zoom shown (`breather.regZoom.mine`);
  meanwhile the UI fades out, the refuge is shown clear and `#reg-note` explains it (`body.reg-zooming`, create.css).
  Demo: `/?level=3#v2` (0…5) replays the step from level 2 to 3. Game pictures are centred. Blur: `#blur-veil`
  (backdrop-filter, radial mask), only around the circle; its centre stays sharp (`applyLook`).
- **Staged home** (picture refuges, Gwen 17.12): the breathing screen itself is drawn under the home (`setStage`,
  `#screen-breathe.stage`, `#refuge-circle.staged`) with the same particles (`stageFx`, shared with the session:
  `Particles.start(..., keep)`). Going into a session or coming back only fades the texts and buttons (0.8 s): the
  picture, the circle and the particles stay where they are.
  Coming back to the staged home from another screen (Face my symptoms, the refuge choice…), the session's
  texts ("Breathe in / out", I feel good) are hidden at once: their fade only runs when a session starts.
  No jump either: Create your refuge has no brightness veil (`#dim`, the companion's breathing brightness): it
  darkened the picture by up to 45 % on each exhale, so the session looked darker than the home (Gwen 17.12: the
  session starts exactly as the home looks; its vignette already breathes). The home coming back has no screen
  fade-in (`calm-return`).

- Follows the biodata with the same rules: the state read during the opening check (`Bio.state`, smoothed;
  the Manual slider is followed live)
  sets the particles (many and fast when tense); the breathing rate read there sets the circle and its clear
  area (`homeLook`). No data yet: calm.
- Into the breathing: the other elements disappear and the circle shrinks to the size the session starts at
  (55 %) while the refuge fades to black; the guide then starts from there.

### Screen transitions

Every screen fades in (0.45 s) instead of a cut, except the breathing screen and the refuge home coming back from a
session, which follow on from what was shown. Checked end to end (17.12): first launch → refuge choice →
How it works → calibration → symptoms → home → Breathe → I feel good → home → Face my symptoms → change → exercise → Breathe →
I feel good → Refuge chip → Create your own → back → home, with no errors.

### Breathing cues along the arcs (Create your refuge)

"Breathe in" and "Breathe out" are written along their arcs, just outside the circle's edge (`CUE_R` 124), instead
of the cue in the middle; the one not under way is at 30 % opacity. They keep their size while the circle grows
(`--cue-k`) and leave with the middle cue's rule (once progress is high).

### Particles (breathing screen, refuge home)

Create your refuge (Gwen 17.12, to link them with the system): the particles come **out of the circle's line**
(the breathing guide's, or the home's arcs): born on its edge, moving outwards (rain falls from there) and fading
as they get far, then born again on the edge (`createParticles().start(canvas, style, origin)`, `circleOrigin` in
src/v2/create.js). Leaving by a side of the screen, they are born again on the circle (they never come in from the
edges). Elsewhere they still fill the whole screen.
Exception: **rain and snow** (`flow`) still come from the top of the screen; the circle is a wall for them: they
slide just outside its line (a small sideways push as they leave it), never cross it, except through the gaps between
the arcs (6 o'clock, and between inhale and exhale), then they stay inside until they leave by a gap. Rain streaks
are drawn behind the drop, so they never reach into the circle. Rain falls straight down (Gwen 17.12).

- A light layer over the refuge (`src/shared/particles.js`), on by default; settings → **Particles**: on / off and the style.
- Also on the refuge home (Create your refuge, under its vignette) and over the picture being chosen, following
  the homes' slow breath (4 s in / 6 s out) as at the start of a session (`fxPreview` in `src/v2/create.js`). The picture
  screen's preview is the same animation as the home (out of its circle, rain and snow sliding around it, the
  home's calm state), only more intense so that it shows clearly: 3 × as many, a little brighter (`boost`).
- Style **Auto**: the game's preset (Hollow Knight glowing orbs, Life is Strange leaves, Firewatch fireflies, Minecraft
  rain, Outer Wilds fire sparks, Subnautica plankton bubbles, Skyrim and The Long Dark snow), fireflies for any
  other video or picture. Rain (e.g. City of Tears) can be chosen by hand.
- Create your refuge: the particles picked under its picture win over the settings' style (home and session show
  what the picture screen showed, also when no chip was tapped: the game's preset, else fireflies); the settings
  can still turn them off. In the game list, the selected game shows (and reopens with) its saved particles.
- They follow the guide (rise a little on the inhale, sink on the exhale, glow with it). In a session, a tense
  body shows many fast particles: 2.5 × the preset's number at 2.6 × its speed, down to 0.3 × (progress 1) and
  0.4 × its speed (calm 1). The refuge home keeps the preset's quiet number and pace.
- Create your refuge: the session's particles carry on from the home's level (the person's state read there,
  `homeParticleLevel`) and only rise from it, with progress and the absolute state (`Bio.state`), so a calm person
  never gets a downpour on pressing Start (`partLvl` in `src/shared/app.js`).

### Breathing guide

- Target: 4 s in / 6 s out = 6 /min (`inspS`, `expS`)
- Always 1.5 breaths/min slower than the measured breathing (`LEAD`), then down step by step to the target
- Never faster than 5.5 s per cycle, ~11 /min (`MIN_CYCLE`)
- Changes by 15 % at most per breath (`MAX_STEP`)
- Exhale share: measured + 5 %, between 50 % and the target (60 %)
- Already slower than the target: keeps the target

### Fixed in code

- Guide sound timing offset 0 ms on top of the automatic latency compensation (`SOUND_OFFSET`)
- Game refuge framing: `focus` and `zoom` in `WORLDS` (only the YouTube link keeps the framing set on the choice screen)

### Settings panel

⚙ or the `D` key, the same panel on every page (`src/shared/settings.js`: on the breathing screen, during the
calibration and on the game page). In Create your refuge on a computer (mouse, not touch), it
opens on the right of the screen and pushes the phone frame to the left, so they never overlap. Choices saved:

- First, in Create your refuge and on the Parallax game page (the places with a calibration): the calibration
  length, whatever the source
- Biodata source (SimData, embedded scenario, manual slider), SimData address; with the embedded scenario only,
  **In crisis** and the scenario length
- Sound: **sound off** (also the speaker button of the breathing screen), **guide sound** volume (60 % by
  default), **music** volume (the refuge's music or video sound at its fullest, 100 % by default)
- With the guide: **brightness** that follows the breathing, **vibration** at each breath and, in the Android
  app, the **flashlight** and the **Glyph** lights of a Nothing phone following the breathing (all off by default)

Below it, the live values and their goal: source (and simulation phase), breathing rate → 6 /min, coherence
→ 0.4 (glow) / 0.7 (refuge fully open), heart rate → 75 bpm, RMSSD → 55 ms, sweat drop → −30 %, calm score
and gain, validation (movement, 10 s, first 3 breaths), refuge, music and guide levels.

## Local videos

The game refuges play `public/v1/videos/<refuge id>.mp4` when it exists, YouTube otherwise. These copies
are git-ignored (the videos belong to their authors): fetch them once with `bash tools/fetch-videos.sh`
(needs `yt-dlp` and `ffmpeg`, e.g. `winget install yt-dlp.yt-dlp Gyan.FFmpeg`).
Their sound is brought to the same loudness (-23 LUFS): the original videos differ by more than 20 dB.
The same script fetches two ambience recordings, sound only, for the game page's parallax places:
`hk-city.m4a` (City of Tears, Quirrel's bench) and `hk-cliffs.m4a` (Howling Cliffs), at the Hot Spring video's
loudness (-21 LUFS).

Only v1 plays the videos. The other tracks only need their sound: `sh tools/extract-audio.sh` (ffmpeg) writes
`public/shared/audio/<id>.mp3` from every file in `public/v1/videos` (first 20 minutes, they loop; ~115 MB instead of
~850 MB, much lighter on a phone), also git-ignored. Create your refuge (v2) plays the games' music from there,
In game parallax (v4) its places' sounds and its game choice's music (each game shows its photo,
`public/shared/games/<id>.jpg`; hkc/hks: HUD removed, hks upscaled ×3 with OpenCV EDSR, ≥3840 px wide). Picture refuges saved before 17.12 still point at `videos/…`: they are read from `audio/`.

## Game page (prototype, `game.html`)

A second page, opened from **In game parallax (v4)** → Hollow Knight: walk (hold ◀ / ▶, or ← →), sit on the bench and get up ("Sit down",
↑, ↓ or Space), then breathe with the guide and its guide sound (`cave` / `spring` presets). As on the breathing
screen, the guide starts a little slower than the measured breathing (SimData's respiration, or the simulation's)
and slows down breath after breath to 4 s in / 6 s out (after an exercise: paced on the heart rate). In a crisis,
**I feel better** fades in with the circle.
The place lights up and the music rises with the same biodata and rules as the breathing screen (SimData, the
simulation or the manual slider); this never goes back down, and if calm drops only the guide comes back.
As there, breathing in a crisis state is almost black and without music (`SEAT_DARK`); both come back as the
measured state leaves the crisis (0.5 → 0.65, `SEAT_CALM`, never back down in a session) and with progress, the
light opening a little more on each inhale of the guide once it has started (`BREATH_LIGHT`), the music rising
from silence. A calm enough state (neutral) is not darkened: the place stays as when standing (soft music, its
light breathing on its own) and lights up with progress.
The "Breathe in / out" text leaves for good with progress (0.5 → 0.9, as there) or after 30 → 45 s of breathing
out of the crisis state (`CUE_CALM_S`): with an average coherence (neutral), progress never gets that high.
A place (`PLACES` in `src/v4/game.js`) = parallax layers (far → near,
each with a depth), music, ground line and bench position; with no layers, a generated cave is drawn.

- The place (Hot Spring or Cave) comes from its tile on the game choice (`#game`), as `game.html?place=…`.
- The guide circle is the same as on the other screens (size and centre of the screen).
- The action above the character ("Guided breathing", "Configure"…) is framed like the game's prompt: a fleur, the
  label in capitals, the scrolls and an arrow under them that slowly bobs up and down. The pieces are cut from the
  game's `prompt_idle0000.png` by `tools/make-prompt.py` (run by `tools/copy-v4-assets.sh`).
- Light: a veil of 35 % before calm comes back (a little less on each inhale), gone once fully lit
  (progress 0.1 → 0.8). Music: rises with progress 0.05 → 0.9, at most 5 %/s.
- Settings: the same panel as everywhere (see above).

The character comes from the local `hollow-knight-js` folder (Hollow Knight © Team Cherry,
sprites from hollow-knight-js by TinTinWinata), for this school project only. They are git-ignored: copy them
once with `bash tools/copy-v4-assets.sh`. Without them the page still runs with a plain placeholder figure.
An optional seated frame can be added as `public/v4/assets/hero/sit.png` (the game has no sitting animation).

### Parallax: the places drawn in layers (`game.html?parallax`)

The same game page with no video picture: its places are flat pictures in layers that scroll at their own depth,
with glowing sparks drifting up slowly between them (not in City of Tears: the rain there) (`SCENES` in
`src/v4/parallax.js`); the world stops at its edges.
Its places:
- Refuges: **Hot Spring** (the skulls far behind with their four waterfalls animated with the game's 8 waterfall
  frames, a 1 s loop blended from frame to frame, kept behind the rocks in front of them; the spring and its bench as the
  ground, the cave's ceiling and rocks in front; its sound is the Hot Spring video's) and **City of Tears, with Quirrel** (the city in the rain far
  behind, the hall and the bench where Quirrel sits, a post in front; the rain falls outside, seen through the
  windows (the game's 6 `ruin_glow_rain` frames, tiled at 12 frames/s) and runs down the glass (its 9 `window_rain`
  frames, 10 frames/s, only on the panes, and on the painted glass column at the right end through its mask, not on
  its bars); the knight sits on his left, turned towards
  him; at the right end the knight stops a step before the floor's edge, the hall stops at mid-screen and the city in the
  rain fills the other half; its sound is an ambience recording at Quirrel's bench, `public/shared/audio/hk-city.mp3`).
- Dizziness: **Howling Cliffs** (the shells in the fog, the cliff and its lamp; its sound is an ambience recording,
  `public/shared/audio/hk-cliffs.mp3`: it fades in and out with the cliff's picture, while the refuge's sound fades out
  with the black and comes back with the refuge). Without the cliffs-parallax files there is no dizziness exercise
  (the old flat cliff montage and `tools/make-cliff.py` were set aside on 17.12).

How it is used:
- Opening it from the game choice ("Save as refuge" on the Parallax track's Hollow Knight tile, itself drawn in
  parallax) never goes through black: only the interface fades out, the page opens on a snapshot of the tile, which
  cross-fades into the game page's scene while its interface fades in.
- The knight is drawn a little taller than on the In game track (8 %, here and on the tile). Wading in the spring, it goes
  under the water line drawn in the picture and its feet reach the spring's bottom: its legs show dimly through the
  water (on the tile they are hidden under the line), with no light ring on the surface.
- Breathing is always on the bench, and in the fountain at Hot Spring. The main spot (start, launch check,
  crisis) is the fountain, or the bench where there is none.
- The place's texts are high on the screen. Under the main spot's text ("This is where you can come back to
  calm") and under Hot Spring's bench text ("You can also sit here to breathe"), ‹ Change refuge › changes the
  refuge standing; it fades in and out with that text (and "Guided breathing"). Seated, while breathing, nothing shows at the top (only the guide, and "Get up" at the bottom of
  the screen). Changing the refuge is smooth: only the place fades through black (1.2 s each way, eased) with its
  music, and the knight goes to the other refuge's main spot. The chosen refuge is kept for the next visit.
- On the left, the camera stops with a signpost in the middle of the screen (Hollow Knight's `sign_post_03`,
  copied by `tools/copy-v4-assets.sh`); the knight walks on alone to the screen's left edge, where the exit is
  (no wall: reaching the edge leaves). "Configure" and the signpost's text only show near the signpost, and come
  and go together.
- The exercises' places are set at that signpost ("Configure"), in the "Face it" panel: the same
  settings as In game (the explanatory text, the symptoms to tap in order, none chosen at first), but only
  dizziness has a place to choose; the others can be put in the order with no place yet.
- First visit (tutorial): "Save as refuge" opens the place with no interface (no arrows, texts, Back or Reset), only
  "Calibrate" above the knight; the options (⚙ and the quick controls) stay, before and during the calibration. Tapping it, "Breathe normally, calmly" and a thin progress line
  show at the top for the calibration length (settings) while the resting values are read (SimData only, saved as
  `bench-parallax.baseline`, not used yet). At the end the interface and the arrows fade in, then the place's
  title. Then both arrows, walking either way, the left one blinking towards "Choose where each exercise takes place";
  walking left stops at the signpost until they are saved (the exit stays closed). Once saved, the text and
  "Configure" stay there, only the text changes (to the exit's). "Guided breathing" is already offered at the
  fountain and the bench, and the refuge can be changed under the main text. "Guided breathing" only shows once the
  place's title has faded in; it fades out together with the place's text, walking away and when the refuge
  changes (through black), and comes back with it. Then the left arrow blinks towards the exit.
- No corridor of symptoms: leaving the refuge, the place fades to black with the character, and the cliff fades
  in right after (no black pause): the character stands at the right edge of the cliff and the person walks it to
  the edge themselves; "Jump" appears there. Before jumping, walking right off the cliff's right edge goes back: the
  cliff fades to black and the character walks into the refuge from the left (In game: back into the corridor of
  symptoms). After the exercise, "Back to the refuge" fades the cliff and its text to black, then the refuge fades
  in with the knight breathing in the fountain. The cliff fades in and out like the refuge (1.4 s, eased, a black
  veil over the scene).
- It keeps its own saved state (`bench-parallax.*` keys), apart from In game.

Build the layers once from the Parallax folder: `python tools/make-parallax.py "<Parallax folder>"`
(into `public/v4/assets/places/hot-spring-parallax/`, `city-parallax/` and `cliffs-parallax/`, git-ignored).
The waterfall frames go in its `waterfalls/` subfolder (`waterfall_spa0000…0007.png`), the rain frames in its
`rain/` subfolder (`ruin_glow_rain0000…0005.png`, `window_rain0000…0008.png`).
It needs Pillow and NumPy; the waterfalls' boxes are `FALLS` in the tool and `falls.boxes` in `src/v4/parallax.js`.

## Running

Node 20.19+ or 22.12+.

```
npm install      # once
npm run dev      # http://localhost:5180 (or double-click start.bat on Windows)
npm run format   # Prettier on every file
```

On a phone, open the `Network:` address shown (same Wi-Fi).

URLs (on a phone, the `Network:` address instead of localhost):

| URL | What |
| --- | --- |
| http://localhost:5180/ | track choice |
| http://localhost:5180/#v1 | YouTube video (v1) |
| http://localhost:5180/#v2 | Create your refuge (v2) |
| http://localhost:5180/?level=0#v2 … ?level=5#v2 | v2, regularity level forced (zoom out from the level below) |
| http://localhost:5180/#v4 | In game parallax (v4) |
| http://localhost:5180/game.html | game page (`?parallax`: places in layers) |
| http://localhost:5180/design-system.html | v2 design system |
The v2 design system is its own page: http://localhost:5180/design-system.html (see Files).
Type: 3 sizes only, `--fs-title` 23 / `--fs-text` 16 / `--fs-small` 13 (`:root` in `src/shared/style.css`);
every `font-size` uses one of them, no uppercase labels; each screen: its question or instruction as `h1` (`.question` in lists), the rest one `.sub` text; `text-wrap: balance` on all texts.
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

Each prototype has its own folder for its code and its assets; what they share is outside them
(refactor of 17.12, Gwen):

- `index.html`: the page shell: landing (the three tracks), back arrow, Reset, the shared breathing screen,
  settings and quick controls. Each prototype puts its own screens in it (its `screens.html`, before the
  breathing screen).
- `src/main.js`: the landing, the router (`#v1`, `#v2`, `#v4`, `#v4/<game>`; older `#create`, `#parallax`,
  `#game` links still work), Reset and the quick controls. Once every prototype's screens are in the page it
  draws the arcs again (`drawArcs`), as the v2 home, calibration and framing arcs are injected after `app.js` runs.
- `src/shared/`: what the prototypes share
  - `app.js`: the app shell (screens, back arrow, address) and the breathing screen (YouTube / picture layer,
    vignette, breathing guide, session loop, end of a session, settings panel mounting). It never imports a
    prototype: the functions of v1 / v2 it calls are in the registry `tracks.js` (`T`), filled by each one.
  - `worlds.js`: the game refuges (`WORLDS`, `MINE`, `gamePhoto`); `dom.js`: `$`
  - `biodata.js`: SimData, simulation and calm score (also the game page)
  - `settings.js`, `settings.css`: the settings panel (also the game page); `store.js`: saved settings (localStorage)
  - `ambience.js`: generated guide sounds, one preset per refuge; `sounds/*.scene.json`: guide sounds made with
    [blueprint-sound](https://www.npmjs.com/package/blueprint-sound) (Layers Scenes from its player). Hollow Knight
    Hot Spring uses one: its `"from": "breath"` mappings follow the guide (0 = empty lungs, 1 = full), not SimData's
    breath. To change it, open the file in the blueprint-sound player, edit, **Save Scene**, and replace the file;
    keep its loudness close to the other presets (`level` in `PRESETS`).
  - `companion.js`: brightness, vibration and Glyph lights that accompany the guide
  - `particles.js`: particles over the refuge (presets per game, fireflies by default)
  - `symptoms.js`: the symptoms and their exercises (v2 and the game page)
  - `style.css`: the shared styles (imported first; each prototype's own styles come after them)
- `src/v1/` YouTube video: `v1.js` (refuge choice on tiles, own YouTube link), `screens.html`, `v1.css`
- `src/v2/` Create your refuge: `create.js` (refuge home, refuge choice, picture + music, symptoms, exercises,
  calibration), `screens.html`, `create.css`, `fireflies.js` (the symptoms' drifting circles)
- `design-system.html` + `src/design/` (`design.js`, `design.css`): the design system of Create your refuge (v2),
  a page apart from the app: text levels, buttons, chips, sliders and particles. Its samples use the app's own
  stylesheets, classes and `particles.js`, and the text levels' numbers are read from them, so it follows the
  app's changes; only the texts the app styles by id (cues, hint, circle labels) repeat their values in
  `design.css`. Add a new component or text level there when the app gets one.
- `src/v4/` In game parallax: `choice.js` (game choice), `screens.html`, `choice.css`, and the game page
  (`game.html` at the root, `game.js`, `game.css`, `parallax.js`)
- `public/shared/games/<id>.jpg`: each game's photo (v2 refuges, v4 game choice), in the repo
- `public/shared/audio/<id>.mp3`: the games' music and ambiences (v2, v4), made by `tools/extract-audio.sh`,
  git-ignored
- `public/v1/videos/<id>.mp4`: the local game videos, only for v1 (`tools/fetch-videos.sh`), git-ignored
- `public/v4/assets/`: the game page's sprites, places and UI (`tools/copy-v4-assets.sh`, `tools/make-*.py`),
  git-ignored. `zones/` holds only the 3 zone pictures the parallax menu shows (refuge_hotspring, refuge_quirrel,
  dizzy_cliffs). The folder was called `public/v4/bench/` before 17.12: rename yours to `public/v4/assets/`.
  The In game track's leftovers (Hot Spring video-place pieces, sheets, previews, home.mp3, other zone pictures,
  the cliff montage, bench.png: the benches are in the places' pictures; `public/shared/audio/hk.mp3` and the
  `.m4a` sources; `public/v1/videos/hk-hs-bg.mp4`, only the source of `hk-hs-bg.mp3`) were set aside in `public/v4/_to_delete/` (git-ignored) on 17.12, to delete by hand.
- `android/app/src/main/java/…/`: the app's own native plugins (`BrightnessPlugin`, `GlyphPlugin`, `TorchPlugin`, `SmoothLight`)
- `capacitor.config.json`, `android/`: Android app (Capacitor)

## Production build

```
npm run build    # dist/: static site, works from a subfolder
npm run preview  # test the build locally
```

On HTTPS, the SimData address must use `wss://`.

### Crisis visibility (17.12)

- Breathing screen (Create your refuge): the refuge shows from the start, dim (at least 60 % opacity) and grey / blurred,
  inside a wide soft vignette (`circleVignette`, also the home's and the calibration end's): clear inside the circle
  (its radius follows the breathing rate), falloff `VIG_FALL` 0.85 × d (to the farthest corner), darkness 0.65 → 0.35;
  only at the very end (opening 0.85 → 1) does it open to the whole screen.
- Refuge home: the absolute state (Bio.state, panic peak ≈ 0.23) is stretched with `smooth(0.3, 0.8)`, so a crisis shows
  fully grey, blurred and with heavy particles; the first reading applies at once.
  The home reads the biodata every time it opens (also after a reload on `#create` or back from a session).
- Rain: 4 × its drops in a crisis (`panic` in the preset) and longer, brighter, thicker streaks when fast; a drizzle once calm.
- The session's end button reads **I feel good** (white, outlined). In Create your refuge it goes back to the home
  without black: the guide fades out, then the home's circle grows back and the rest fades in.
