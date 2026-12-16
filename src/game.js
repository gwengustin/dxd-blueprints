/* Bench refuge (MVP): walk to a bench, sit down, breathe.
 * - Touch: hold ◀ / ▶ to walk, "Sit down" appears near the bench. Keyboard: ← → and ↓ / Space.
 * - Seated: a 4 s in / 6 s out guide (6 breaths/min) with its guide sound. The place lights up and the music
 *   rises with the same biodata as the refuges' screen (SimData, the simulation or the manual slider,
 *   src/biodata.js); this progress never goes back down (positive feedback only).
 * - Settings (⚙ or the D key): the same panel as the refuges' screen (src/settings.js).
 * - A place = parallax layers + music + where the bench and the ground are (PLACES below), chosen on the game
 *   choice (index.html#game) and passed as ?place=…
 * The images and the music are the person's local files in public/bench/ (git-ignored, see README).
 * If a file is missing, the scene still runs: a generated cave, a plain original placeholder figure. */

import { BreathVoice } from "./ambience.js";
import { Bio, smooth } from "./biodata.js";
import { Companion } from "./companion.js";
import { Settings, mountSettings } from "./settings.js";
import { SCENES, loadScene, drawScene, sceneCam } from "./parallax.js";

// parallax (game.html?parallax, the Parallax track of index.html): the places drawn in parallax (src/parallax.js) instead of the
// videos, its own saved state (bench-parallax.* keys). Refuges: Hot Spring and City of Tears (changed standing, under
// the place's text); breathing on the bench (and in Hot Spring's fountain); the exercises' places are set on the
// left, before the exit (only dizziness has one: Howling Cliffs)
const PARALLAX = new URLSearchParams(location.search).has("parallax");
const KEY = PARALLAX ? "bench-parallax." : "bench.";

const HS = "bench/places/hot-spring/";
// dense stalactites along the ceiling: two rows (back = paler, front = darker and faster), fixed pseudo-random layout
const STALACTITES = [
  "roof_FG_rock_07_0003_03", "roof_FG_rock_07_0004_02", "roof_FG_rock_07_0005_01",
  "roof_FG_rock_08_0000_06", "roof_FG_rock_08_0001_05", "roof_FG_rock_08_0002_04",
  "roof_FG_rock_08_0005_01", "roof_FG_rock_09_0000_02", "roof_FG_rock_09_0001_01",
];
function ceiling(from, to, step, depth, hMin, hMax, alpha, seed) {
  const out = [];
  for (let i = 0, x = from; x < to; i++, x += step) {
    const r = (k) => { const v = Math.sin((i + 1) * 12.9898 + seed * 78.233 + k) * 43758.5453; return v - Math.floor(v); };
    out.push({
      src: HS + STALACTITES[Math.floor(r(1) * STALACTITES.length)] + ".png",
      depth, alpha,
      x: x + (r(2) - 0.5) * step,
      h: hMin + r(3) * (hMax - hMin),
      y: -0.03 - r(4) * 0.05,
    });
  }
  return out;
}

const PLACES = [
  {
    // the local Hot Spring video as background, a few foreground pieces on top
    id: "hot-spring",
    name: "Hot Spring in Deepnest",
    game: "hk", // its tile on the game choice (the back link goes there)
    sound: "spring", // guide sound (src/ambience.js)
    width: 2.4,
    ground: 0.87, // the video's own ground / water line
    benchX: 0.85, // on the right bank
    // the spring in the video (share of the world width): walking there, the character wades in, up to "depth"
    // (share of the screen height), and the part under the surface is veiled by the water
    water: { from: 0.24, to: 0.72, depth: 0.035 }, // ~ the legs: the head stays out
    music: null, // the background video's own sound is used (video.sound)
    sky: ["#1a1d33", "#3b3f63"], // gradient top → bottom (shown until the video plays)
    // background video (the person's local copy, public/videos, git-ignored): start (s), focus = point of the
    // video kept in view (0 → 1), zoom (crops the game's interface out), depth = parallax with the camera
    // world: true = the video IS the world (it scrolls with the ground, its own bench and water are used);
    // zoom = video height × screen height, focusY = video point at mid-screen (chosen so its ground sits at "ground")
    video: { src: "videos/hk-hs-bg.mp4", sound: true, start: 0, world: true, zoom: 1.5, focusY: 0.553 },
    // props: x = left edge, optional w = width (world units, screen height = 1), y = top and h = height (share of screen height),
    // depth: 0 = fixed, 1 = moves with the ground, > 1 = foreground
    props: [
      // foreground rocks (move faster than the ground)
      { src: HS + "rocks-a.png", depth: 1.3, x: -0.1, y: 0.88, h: 0.3 },
      { src: HS + "rocks-c.png", depth: 1.3, x: 0.75, y: 0.92, h: 0.22 },
      { src: HS + "rocks-b.png", depth: 1.3, x: 1.5, y: 0.9, h: 0.28 },
      { src: HS + "rocks-d.png", depth: 1.3, x: 2.4, y: 0.87, h: 0.32 },
      { src: HS + "rocks-e.png", depth: 1.3, x: 3.0, y: 0.92, h: 0.2 },
    ],
  },
  {
    // parallax: the same cave drawn in parallax (src/parallax.js), no video picture
    id: "hot-spring-parallax",
    name: "Hot Spring in Deepnest",
    game: "hk",
    sound: "spring",
    scene: "hot-spring", // SCENES in src/parallax.js
    width: 2.67, // until its pictures are loaded (then: the ground picture's width)
    ground: 0.87,
    benchX: 0.868, // the bench of the ground picture
    seat: 0.03, // its seat, above the ground (share of the screen height; the seated frame sits a little low)
    ownBench: true, // the bench is in the picture: bench.png is not drawn
    // surface: the water line drawn in the picture (a little under the ground), where the knight goes under;
    // depth: deep enough for its feet to reach the spring's bottom
    water: { from: 0.26, to: 0.71, depth: 0.049, surface: 0.877 },
    music: "videos/hk-hs-bg.mp4", // the Hot Spring video's own sound (its picture is not used)
    sky: ["#0b0f22", "#262d52"],
  },
  {
    // parallax: City of Tears, the bench where Quirrel sits; the knight sits on his left, turned towards him
    id: "city-parallax",
    name: "City of Tears, with Quirrel",
    game: "hk",
    sound: "cave",
    scene: "city",
    width: 2.56,
    ground: 0.74,
    benchX: 0.66, // the knight's seat, left of Quirrel
    seat: 0.03,
    sitDir: 1,
    ownBench: true,
    music: "videos/hk-city.m4a", // an ambience recording at Quirrel's bench (local copy, tools/fetch-videos.sh)
    sky: ["#070a16", "#1b2442"],
  },
  {
    id: "cave",
    name: "Cave",
    game: "hk",
    sound: "cave",
    // parallax layers, far → near: image under public/ + depth (0 = fixed, 1 = moves with the ground).
    // Empty = generated cave layers.
    layers: [],
    width: 2.2, // world width × screen height (how far you can walk)
    ground: 0.8, // ground line, share of the screen height
    benchX: 0.62, // bench position, share of the world width
    music: "bench/home.mp3",
  },
];

const SPRITES = {
  idle: [1, 2, 3, 4, 5].map((i) => `bench/hero/idle_0${i}.png`),
  walk: [1, 2, 3, 4, 5, 6, 7, 8].map((i) => `bench/hero/walk_0${i}.png`),
  jump: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => `bench/hero/jump_${String(i).padStart(2, "0")}.png`),
  sit: ["bench/hero/sit.png"], // optional: drop a seated frame here; otherwise idle is used on the bench
  bench: "bench/bench.png",
};

const IN_S = 4,
  OUT_S = 6; // guide: 6 breaths/min, exhale longer than inhale
const DARK = 0.35; // darkness of the place before calm starts to come back (a little less on each inhale)
const CHECK_DARK = 0.3; // added while the launch check runs (no interface yet)
// breathing (seated), as on the refuges' screen (src/main.js): in a crisis state the place is almost black and
// silent, then the light and the music come back as the state leaves the crisis and with progress, the light
// opening a little more on each inhale of the guide. A calm enough state (neutral) is not darkened.
const SEAT_DARK = 0.45; // added while breathing in a crisis state
const SEAT_CALM = [0.5, 0.65]; // measured state (Bio.state): crisis below (CRISIS, src/biodata.js) → darkness gone above
const BREATH_LIGHT = 0.35; // how much the light opens / closes with each breath (once progress has started)
const MUSIC_RISE = 0.05; // per s: the music never rises faster (no sudden entry), as on the refuges' screen
const MUSIC_DUCK = 0.6; // guide sound lowered by up to 60 % under the full music
const FADE_OUT = 1.5; // s: the guide sound fades out when getting up
const HERO_H = 0.17; // character height × screen height
const PARALLAX_SCALE = 1.08; // parallax: the knight a little taller (its feet reach the spring's bottom)
const SIT_SCALE = 0.85; // the seated frame is drawn a little smaller (its image is framed larger)
const SPEED = 0.38; // walking speed, screen heights per second
const SIT_RANGE = 0.22; // how close to the bench (screen heights) "Sit down" appears

const $ = (id) => document.getElementById(id);
const canvas = $("scene"),
  ctx = canvas.getContext("2d");

/* ---------- assets ---------- */
function loadImg(src) {
  return new Promise((ok) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => ok(null); // missing file → placeholder
    img.src = src;
  });
}
const loadAll = (list) => Promise.all(list.map(loadImg)).then((a) => a.filter(Boolean));
const img = { idle: [], walk: [], sit: [], jump: [], bench: null, sign: null, layers: [], props: [] };
let world = null; // the place's parallax scene once loaded (src/parallax.js), null otherwise
const bgVideo = document.createElement("video");
bgVideo.muted = true; // unmuted on "Enter" when the place uses the video's sound (video.sound)
bgVideo.loop = true;
bgVideo.playsInline = true;

/* ---------- state ---------- */
let place = PLACES[0];
let W = 0,
  H = 0,
  worldW = 2;
const hero = { x: 0.3, dir: 1, state: "idle", t: 0, jump: 0 }; // jump = start time (ms), 0 = on the ground
const JUMP_S = 0.6, JUMP_H = 0.16; // hop out of the water: duration (s), height (× screen height)
let input = 0, // -1 left, 1 right
  sitting = false,
  sitStart = 0,
  glow = 0, // light of the place, 0 → 1, only rises
  musicLvl = 0, // 0 → 1, only rises
  started = false;
const music = new Audio();
music.loop = true;
music.volume = 0;
// the cliff's own sound (dizziness exercise): fades in with its scene while the refuge's sound fades out
const cliffSnd = new Audio();
cliffSnd.loop = true;
cliffSnd.volume = 0;
const CLIFF_VOL = 0.6; // its level, as the refuge's music half-way through progress

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  worldW = world ? world.w : place.width; // a parallax scene is as wide as its ground picture
}
// the camera stops at the world's edges (a world video or a parallax scene) instead of following freely
const bounded = () => !!(place.video?.world || world);
window.addEventListener("resize", resize);

let introDone = false;
async function setPlace(p) {
  place = p;
  // the previous place's sound stops (video sound or music)
  bgVideo.pause();
  if (!p.video) {
    bgVideo.removeAttribute("src");
    bgVideo.load();
  }
  if (p.video) {
    bgVideo.src = p.video.src;
    if (started) (bgVideo.muted = !p.video.sound), (bgVideo.volume = 1);
    // ?t= : the time the game choice's preview was at, so the picture carries on
    const t0 = parseFloat(new URLSearchParams(location.search).get("t"));
    bgVideo.addEventListener("loadedmetadata", () => (bgVideo.currentTime = t0 >= 0 && !introDone ? t0 : p.video.start || 0), { once: true });
    bgVideo.play().catch(() => {}); // muted until the first touch
  } else bgVideo.removeAttribute("src");
  img.layers = (
    await Promise.all((p.layers || []).map(async (l) => ({ ...l, img: await loadImg(l.src) })))
  ).filter((l) => l.img);
  img.props = (
    await Promise.all((p.props || []).map(async (l) => ({ ...l, img: await loadImg(l.src) })))
  ).filter((l) => l.img);
  world = p.scene ? await loadScene(SCENES[p.scene]) : null;
  if (world && !world.layers.length) world = null; // pictures missing: the plain fallbacks
  resize();
  hero.x = Math.min(0.3, worldW * 0.15);
  if (p.music !== music.dataset.src) {
    music.dataset.src = p.music || "";
    music.pause();
    if (p.music) music.src = p.music;
    else music.removeAttribute("src"), music.load();
    if (started && p.music) music.play().catch(() => {});
  }
}

/* ---------- input ---------- */
function hold(btn, dir) {
  const on = (e) => {
    e.preventDefault();
    input = dir;
    btn.classList.add("held");
  };
  const off = () => {
    if (input === dir) input = 0;
    btn.classList.remove("held");
  };
  btn.addEventListener("pointerdown", on);
  ["pointerup", "pointercancel", "pointerleave"].forEach((ev) => btn.addEventListener(ev, off));
}
hold($("left"), -1);
hold($("right"), 1);
window.addEventListener("keydown", (e) => {
  // keyboard: any move / rest key, or Escape, gets down from the bench menu
  if (menuOpen && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " ", "Escape"].includes(e.key)) {
    e.preventDefault();
    return closeMenu();
  }
  // keyboard: only the directions whose arrow is shown
  if (e.key === "ArrowLeft") input = $("left").hidden || detecting ? input : -1;
  else if (e.key === "ArrowRight") input = $("right").hidden || detecting ? input : 1;
  // ↑, ↓ or Space: sits down on the bench / gets up (jumps from the cliff)
  else if (e.key === "ArrowUp" || e.key === "ArrowDown" || e.key === " ") mode === "fall" ? jump() : toggleSit();
});
window.addEventListener("keyup", (e) => {
  if ((e.key === "ArrowLeft" && input < 0) || (e.key === "ArrowRight" && input > 0)) input = 0;
});
$("sit").addEventListener("click", () => (mode === "fall" ? jump() : toggleSit()));
// mouse over the character: its action glows
window.addEventListener("pointermove", (e) => {
  const on =
    mode === "refuge" && !$("sit").hidden && heroBox && !e.target.closest("button, a, .panel") &&
    Math.abs(e.clientX - heroBox.x) < heroBox.w && e.clientY > heroBox.top - 40 && e.clientY < heroBox.bottom;
  $("sit").classList.toggle("glow", !!on);
  document.body.classList.toggle("hero-hover", !!on);
});
// a tap on the character does the same as its action (when one is shown)
let heroBox = null;
window.addEventListener("pointerup", (e) => {
  if (mode !== "refuge" || $("sit").hidden || !heroBox || e.target.closest("button, a, .panel")) return;
  const x = e.clientX,
    y = e.clientY; // the canvas covers the window, drawn in CSS pixels
  if (Math.abs(x - heroBox.x) < heroBox.w && y > heroBox.top - 40 && y < heroBox.bottom) toggleSit();
});

const benchX = () => place.benchX * worldW;
// rest spots: the bench, and the middle of the spring when the place has one
const restSpots = () => {
  const spots = [{ id: "bench", x: benchX() }];
  if (place.water) spots.push({ id: "water", x: ((place.water.from + place.water.to) / 2) * worldW });
  // parallax: the exercises' places are set on the left, just before the exit
  if (PARALLAX) spots.push({ id: "config", x: CONFIG_X, range: CONFIG_RANGE });
  return spots;
};
// where the place's main screen is (start, launch check, crisis): the fountain, or else the bench
const mainSpot = () => restSpots().find((r) => r.id === "water") || restSpots()[0];
// the spot that opens the settings menu: the bench (In game) or the left before the exit (parallax)
const CONFIG_ID = PARALLAX ? "config" : "bench";
const nearSpot = () => restSpots().find((r) => Math.abs(hero.x - r.x) < (r.range || SIT_RANGE));
const nearBench = () => !!nearSpot();
let restAt = null; // "bench" | "water" while resting

/* ---------- scenes: refuge (fountain + bench), exposure room, fall (dizziness) ---------- */
let mode = "refuge"; // "refuge" | "expo" | "fall"
const WALL_X = 0.45; // In game: where the walk stops before the left exit (world units)
const CONFIG_X = 0.57; // parallax: the settings spot (its signpost), before the exit
const CONFIG_RANGE = 0.12; // parallax: "Configure" only near the signpost (walking on to the exit, it goes)
// parallax: the camera stops with the signpost in the middle of the screen, and the character walks on alone
// to the screen's left edge, where the exit is (on a wide screen: the world's edge)
const camLeft = () => CONFIG_X - W / H / 2;
const wallX = () => (PARALLAX ? Math.max(0.1, camLeft() + 0.08) : WALL_X);
let wallPassed = false; // reset when walking back to the right
let configReached = false; // parallax, first visit: the settings' text has shown (the left arrow stops blinking)
let benchTextDone = false,
  benchReached = false, // first visit: the bench's text has shown (the right arrow stops blinking)
  leftHint = false; // after the bench screen: the left arrow blinks (towards "Face it")
let wallSeen = false,
  wallDone = !!localStorage.getItem(KEY + "wallDone"); // gone through once: no more stop at the wall // the wall has been reached once (the first visit's blinking arrow stops)
// first visit: "symptoms" (define them first: the left arrow blinks) → "bench" (then the bench: the right arrow blinks)
// → "done"; from the second visit on the biodata are read at launch to detect a crisis
// parallax: "calibrate" (no interface, only "Calibrate": the person breathes normally while the resting values are
// read; then the place's title and the arrows fade in) → "symptoms" (go left to set the exercises' places: the left
// arrow blinks, no exit yet) → "done"
const tutorialStep = () =>
  store.order ? "done" : PARALLAX ? (localStorage.getItem(KEY + "calibrated") ? "symptoms" : "calibrate") : "bench";
const DETECT_S = 8; // s of biodata read at launch before deciding (crisis: Bio.crisis, src/biodata.js)
let detecting = 0, // start time (ms) of the launch check, 0 = not checking
  greeted = 0; // time (ms) the fountain text may fade in
// while the launch check runs: no text, no arrows and a darker place (only its breathing light), until it is known
// whether a breathing session starts; 1 → 0 eased after the decision (about the place's title fade-in)
let checkDark = 0;
let seat = 0; // 0 standing → 1 breathing (eased): the session's darkness and silence
let seatCalm = 0; // 0 → 1 this session: out of the crisis state (lifts the darkness and the silence, never back)
// the "Breathe in / out" text leaves for good once progress is high (0.5 → 0.9, as on the refuges' screen), or after
// a while breathing out of the crisis state: a neutral state with average coherence never gets that progress
const CUE_CALM_S = [30, 45]; // s breathing out of crisis: the text fades out between these
let calmTime = 0,
  cueGone = 0; // 0 → 1 this session, never back
const TITLE_IN_S = 2.5; // the place's title fades in over this time; "Guided breathing" only shows after it
let crisis = false; // launched in a crisis: calm-down in the water, arrows hidden, "Ça va mieux"
// texts that fade in near a spot of the refuge (x as a share of the world width, or "left" = the left exit)
const SAYINGS = [
  { at: "water", text: "This is where you can come back to calm" },
  { at: "bench", text: "Here you can set your refuge and the symptoms you want to face" },
  { at: "left", text: "Leaving this room, you can face your symptoms to handle your attacks better" },
];
// parallax: the main spot (fountain or bench), Hot Spring's bench, the settings on the left
const sayings = () =>
  PARALLAX
    ? [
        { at: "main", text: "This is where you can come back to calm" },
        ...(mainSpot().id === "water" ? [{ at: "bench", text: "You can also sit here to breathe" }] : []),
        tutorialStep() === "symptoms"
          ? { at: "left", text: "Choose where each exercise takes place" }
          : SAYINGS[2],
      ]
    : SAYINGS;
const SYMPTOMS = [
  { id: "heart", name: "Pounding / irregular heartbeat" },
  { id: "breath", name: "Short / difficult breathing" },
  { id: "dizzy", name: "Dizziness" },
  { id: "muscles", name: "Trembling / muscle tension" },
  { id: "hyper", name: "Fast breathing (hyperventilation)" },
  { id: "heat", name: "Hot flushes / sweating" },
  { id: "throat", name: "Tight throat" },
  { id: "nausea", name: "Nausea" },
  { id: "dereal", name: "Feeling unreal (derealisation)" },
];
const store = {
  get order() {
    try {
      return JSON.parse(localStorage.getItem(KEY + "expoOrder")) || null;
    } catch {
      return null;
    }
  },
  set order(v) {
    localStorage.setItem(KEY + "expoOrder", JSON.stringify(v));
  },
  get dizzy() {
    return localStorage.getItem(KEY + "dizzy") || "howling-cliffs";
  },
  set dizzy(v) {
    localStorage.setItem(KEY + "dizzy", v);
  },
};
const sayEl = $("say");
function say(text, alpha) {
  if (text && sayEl.dataset.text !== text) {
    sayEl.dataset.text = text;
    $("say-text").textContent = text;
  }
  sayEl.style.opacity = alpha;
}

let voiceOff = null;
// leaving on the left: walks off screen (walk animation) while the screen fades to black, then the room
let leaving = 0; // start time (ms) of the exit, 0 = not leaving
const LEAVE_S = 1.4;
let leaveFadeA = 0, // black over the scene while leaving (the character stays drawn on top)
  heroScreenX = 0.5; // where the character is on the screen (share of the width)
// coming back from the cliff: walks in from the left edge while the black fades away
let arriving = 0; // start time (ms) of the arrival, 0 = not arriving
function toggleSit() {
  if (menuOpen) return closeMenu();
  if (mode !== "refuge" || leaving) return;
  if (tutorialStep() === "calibrate") return startCalibration();

  if (!sitting && (!nearBench() || refugeVeil.to)) return; // (changing the refuge: fading out with the place)
  if (!sitting && nearSpot().id === CONFIG_ID) return openMenu();
  sitting = !sitting;
  document.body.classList.toggle("sitting", sitting);
  $("sit-text").textContent = sitting ? "Get up" : "Rest";
  if (sitting) {
    const spot = nearSpot();
    restAt = spot.id;
    hero.x = spot.x;
    if (spot.id === "bench" && place.sitDir) hero.dir = place.sitDir; // turned towards Quirrel
    sitStart = performance.now();
    cycles = []; // the guide starts from the person's breathing
    seatCalm = 0;
    calmTime = cueGone = 0;
    Bio.start(sitStart); // a session: biodata from now on
    clearTimeout(voiceOff);
    BreathVoice.start(place.sound);
  } else {
    paced = false;
    $("cue").style.opacity = 0;
    Bio.stop();
    Companion.stop($("dim"));
    BreathVoice.fadeOut(FADE_OUT);
    voiceOff = setTimeout(() => BreathVoice.stop(), FADE_OUT * 1000);
  }
}

// no intro screen: the first touch / key starts the sound (browsers need a gesture for it)
function start() {
  if (started) return;
  started = true;
  if (place.music) music.play().catch(() => {});
  if (place.video) {
    bgVideo.muted = !place.video.sound;
    bgVideo.volume = 0;
    bgVideo.play().catch(() => {});
  }
}
window.addEventListener("pointerdown", start);
window.addEventListener("keydown", start);

/* ---------- settings (⚙ or the D key, src/settings.js) ---------- */
mountSettings({ parent: document.body, gear: $("gear"), veil: $("dim"), calibration: () => PARALLAX });
Settings.onSound((st) => BreathVoice.setVolume(st.muted ? 0 : st.guideVolume));
Settings.probe(); // is SimData running? (otherwise the simulation is used)

/* ---------- breathing ---------- */
// returns lungs 0 (empty) → 1 (full) and the phase, for the current time while seated
// Each breath's length is set when it starts, and only then:
// - adaptive (as the refuges' screen, src/main.js): a little slower than the person's own breathing (SimData's
//   respiration, or the simulation's), then slower breath after breath until the target 4 s / 6 s
// - paced on the heart rate (after an exercise): faster when the heart is fast (up to 12/min at 115 bpm), down to
//   6/min at 75 bpm
let paced = false;
let cycles = []; // the session's breaths so far: [{ t0 (s), c (length, s), r (exhale share) }]
const LEAD = 0.25; // the guide is ~25 % slower than the person's breathing
const MIN_CYCLE = 5.5; // never faster than ~11 breaths/min, even in the middle of a crisis
const MAX_STEP = 0.15; // a breath never changes by more than 15 % from the one before
const hrCycle = () => 60 / (6 + 6 * smooth(75, 115, Bio.bpm || 75));
function planCycle(prev) {
  const target = IN_S + OUT_S,
    tRatio = OUT_S / target;
  if (paced) return { c: hrCycle(), r: tRatio };
  if (!prev) Bio.simFrame(0); // the simulated breathing at the session's start
  const user = Bio.userBreath();
  let c = Math.min(target, Math.max(user.cycle * (1 + LEAD), Math.min(target, MIN_CYCLE)));
  if (prev) c = Math.min(prev.c * (1 + MAX_STEP), Math.max(prev.c * (1 - MAX_STEP), c));
  if (user.cycle >= target) c = target; // already slow enough: the target
  return { c, r: Math.min(tRatio, Math.max(0.5, user.ratio || 0.5) + 0.05) }; // the exhale lengthens towards 60 %
}
function cycleAt(t) {
  if (!cycles.length) cycles.push({ t0: 0, ...planCycle(null) });
  let l = cycles[cycles.length - 1];
  while (l.t0 + l.c <= t) cycles.push((l = { t0: l.t0 + l.c, ...planCycle(l) }));
  for (let i = cycles.length - 1; i >= 0; i--) if (cycles[i].t0 <= t) return { ...cycles[i], u: t - cycles[i].t0 };
  return { ...cycles[0], u: 0 };
}
function breath(now) {
  const t = (now - sitStart) / 1000 - 1.5; // a short rest before the first inhale
  if (t < 0) return { lungs: 0, phase: null };
  const { c, r: ex, u } = cycleAt(t),
    dIn = c * (1 - ex),
    dOut = c - dIn;
  const r = IN_S / (IN_S + OUT_S); // share of the circle for the inhale (the guide's arcs do not change)
  // u: progress in the phase (0 → 1), for the guide's companions; c: this breath's length
  if (u < dIn) {
    const e = (1 - Math.cos((u / dIn) * Math.PI)) / 2;
    return { lungs: e, phase: "in", s: r * e, u: u / dIn, c };
  }
  const e = (1 - Math.cos(((u - dIn) / dOut) * Math.PI)) / 2;
  return { lungs: 1 - e, phase: "out", s: r + (1 - r) * e, u: (u - dIn) / dOut, c };
}

/* ---------- guide circle (ported from src/main.js) ---------- */
const ARC = { cx: 150, cy: 150, r: 115 },
  GAP = 0.2; // half-gap in radians at the bottom and between inhale / exhale
const arcPt = (phi) => [ARC.cx - ARC.r * Math.sin(phi), ARC.cy + ARC.r * Math.cos(phi)];
function arcPath(a, b) {
  const [x1, y1] = arcPt(a),
    [x2, y2] = arcPt(b);
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${ARC.r} ${ARC.r} 0 ${b - a > Math.PI ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}
{
  const m = (2 * Math.PI * IN_S) / (IN_S + OUT_S);
  $("arc-in").setAttribute("d", arcPath(GAP, m - GAP));
  $("arc-out").setAttribute("d", arcPath(m + GAP, 2 * Math.PI - GAP));
}
// opacity: the guide's presence (it steps back as calm comes back)
function drawGuide(b, opacity) {
  const g = $("guide");
  g.style.opacity = b.phase ? opacity : 0;
  if (!b.phase) return;
  const phi = 2 * Math.PI * b.s,
    [x, y] = arcPt(phi),
    ball = $("ball");
  // turned along the curve (direction of travel: clockwise on screen)
  const ang = (Math.atan2(-Math.sin(phi), -Math.cos(phi)) * 180) / Math.PI;
  ball.setAttribute("transform", `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${ang.toFixed(1)})`);
  const m = (2 * Math.PI * IN_S) / (IN_S + OUT_S);
  ball.style.opacity = smooth(0.02, GAP * 1.8, Math.min(phi, 2 * Math.PI - phi, Math.abs(phi - m)));
}

let amb = 0; // smoothed ambient breathing light 0 → 1
function ambientLungs(now) {
  const c = IN_S + OUT_S,
    u = (now / 1000) % c;
  return u < IN_S ? (1 - Math.cos((u / IN_S) * Math.PI)) / 2 : (1 + Math.cos(((u - IN_S) / OUT_S) * Math.PI)) / 2;
}

/* ---------- drawing ---------- */
const motes = Array.from({ length: 40 }, () => ({
  x: Math.random(),
  y: Math.random(),
  r: 0.5 + Math.random() * 1.5,
  s: 0.2 + Math.random() * 0.6,
}));

// generated rock ridge for one parallax layer (deterministic, tiles horizontally)
function ridge(seed, n) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const x = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
    pts.push(x - Math.floor(x));
  }
  pts[n] = pts[0];
  return pts;
}
const CAVE = [
  { depth: 0.2, top: 0.35, amp: 0.25, color: "#0c1120", pts: ridge(1, 9) },
  { depth: 0.5, top: 0.5, amp: 0.2, color: "#0a0e19", pts: ridge(2, 7) },
];

function drawProps(cam, unit, front, lungs) {
  for (const l of img.props) {
    if ((l.depth > 1) !== front) continue;
    const h = l.h * H,
      w = l.w ? l.w * unit : (h * l.img.width) / l.img.height; // optional w stretches the piece
    ctx.globalAlpha = (l.alpha ?? 1) * (l.breathe ? 0.6 + 0.4 * lungs : 1);
    ctx.drawImage(l.img, (l.x - cam * l.depth) * unit, l.y * H, w, h);
  }
  ctx.globalAlpha = 1;
}

function drawBackground(cam, unit, now, lungs) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  const sky = place.sky || ["#05070d", "#141a2a"];
  g.addColorStop(0, sky[0]);
  g.addColorStop(1, sky[1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  const v = place.video;
  if (v && v.world && bgVideo.readyState >= 2) {
    const dh = H * v.zoom,
      dw = (dh * bgVideo.videoWidth) / bgVideo.videoHeight;
    ctx.drawImage(bgVideo, -cam * unit, H / 2 - v.focusY * dh, dw, dh);
  } else if (v && bgVideo.readyState >= 2) {
    // cover the screen, zoomed in on the focus point, panning a little with the camera
    const vw = bgVideo.videoWidth,
      vh = bgVideo.videoHeight,
      k = Math.max(W / vw, H / vh) * (v.zoom || 1),
      dw = vw * k,
      dh = vh * k,
      pan = (cam - (worldW - W / unit) / 2) * unit * (v.depth || 0);
    let x = W / 2 - v.focus[0] * dw - pan,
      y = H / 2 - v.focus[1] * dh;
    x = Math.min(0, Math.max(W - dw, x));
    y = Math.min(0, Math.max(H - dh, y));
    ctx.drawImage(bgVideo, x, y, dw, dh);
  }

  if (world) {
    drawScene(ctx, W, H, world, cam, now, false, glow);
    drawProps(cam, unit, false, lungs);
    return;
  }
  if (img.layers.length) {
    // image layers: each scrolls at its depth and repeats horizontally
    for (const l of img.layers) {
      const h = H * (l.height || 1),
        w = (h * l.img.width) / l.img.height,
        off = (((cam * unit * l.depth) % w) + w) % w;
      for (let x = -off; x < W; x += w) ctx.drawImage(l.img, x, H - h - (l.bottom || 0) * H, w, h);
    }
    return;
  }
  if (img.props.length) {
    if (!place.video) {
      ctx.fillStyle = "#101220"; // floor under the ground pieces, from the walking line down
      ctx.fillRect(0, (place.ground + 0.02) * H, W, H);
    }
    drawProps(cam, unit, false, lungs);
    drawMotes(cam, unit, now);
    return;
  }

  // generated cave: two rock ridges in parallax, slow drifting motes, ground
  for (const r of CAVE) {
    const span = W * 1.5,
      off = (((cam * unit * r.depth) % span) + span) % span,
      n = r.pts.length - 1;
    ctx.fillStyle = r.color;
    for (let base = -off; base < W; base += span) {
      ctx.beginPath();
      ctx.moveTo(base, H);
      r.pts.forEach((v, i) => ctx.lineTo(base + (i / n) * span, H * (r.top + r.amp * v)));
      ctx.lineTo(base + span, H);
      ctx.fill();
    }
  }
  drawMotes(cam, unit, now);
  ctx.fillStyle = "#07090f";
  ctx.fillRect(0, place.ground * H, W, H);
}

function drawMotes(cam, unit, now) {
  ctx.fillStyle = "rgba(200,210,255,0.4)";
  for (const m of motes) {
    const x = (((m.x * W - cam * unit * 0.8) % W) + W) % W;
    const y = (((m.y - (now / 1000) * m.s * 0.01) % 1) + 1) % 1;
    ctx.beginPath();
    ctx.arc(x, y * H * place.ground, m.r, 0, 7);
    ctx.fill();
  }
}

// plain original placeholder when no sprite files are there: a small rounded figure
function drawPlaceholder(x, y, h) {
  ctx.fillStyle = "#d8dce6";
  ctx.beginPath();
  ctx.ellipse(x, y - h * 0.72, h * 0.2, h * 0.22, 0, 0, 7);
  ctx.fill();
  ctx.fillStyle = "#2a2f3d";
  ctx.beginPath();
  ctx.ellipse(x, y - h * 0.25, h * 0.18, h * 0.26, 0, 0, 7);
  ctx.fill();
}

function drawSprite(frames, fps, x, y, h, dir, now) {
  if (!frames.length) return drawPlaceholder(x, y, h);
  const f = frames[Math.floor((now / 1000) * fps) % frames.length];
  const w = (h * f.width) / f.height;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir, 1);
  ctx.drawImage(f, -w / 2, -h, w, h);
  ctx.restore();
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  cliffSound(dt);
  if (mode === "expo") {
    drawExpo(now, dt);
    return requestAnimationFrame(frame);
  }
  if (mode === "fall") {
    drawFall(now, dt);
    return requestAnimationFrame(frame);
  }

  // a "world" video sets the world width once its size is known
  const vw0 = place.video?.world && bgVideo.videoWidth;
  if (vw0) {
    const w = (bgVideo.videoWidth / bgVideo.videoHeight) * place.video.zoom;
    // the video's size arrives after the start: keep the character at the same place in the world
    // (e.g. the fountain) instead of jumping when resting snaps it to the spot
    if (w !== worldW) hero.x *= w / worldW;
    worldW = w;
    if (!leaving && !arriving) hero.x = Math.max(0.15, Math.min(worldW - 0.15, hero.x)); // leaving / arriving walks past the edge
  }
  // parallax, first visit: no walking before the calibration; while it runs, its progress
  const calibStep = tutorialStep() === "calibrate";
  if (calibStep) input = 0;
  if (calib) stepCalibration(now);
  // leaving: walk left on its own, past the edge, while fading to black
  if (leaving) {
    const t = (now - leaving) / 1000 / LEAVE_S;
    hero.x -= SPEED * dt;
    hero.dir = -1;
    input = -1;
    if (t >= 1 || (!PARALLAX && heroScreenX < 0.25)) {
      leaving = 0;
      leaveFadeA = 0;
      // parallax: no corridor, a short black and the cliff (only dizziness has a place)
      if (PARALLAX) enterFall(null);
      else enterExpo(null, heroScreenX);
      return requestAnimationFrame(frame);
    }
    // parallax: black right at the end, and the cliff fades in straight away (no black pause)
    leaveFadeA = PARALLAX ? smooth(0.1, 1, t) : smooth(0.1, 0.8, t);
  }
  // arriving (back from the cliff): walks in on its own from the left while the black fades away
  else if (arriving) {
    const t = (now - arriving) / 1000 / LEAVE_S;
    hero.x += SPEED * dt;
    hero.dir = 1;
    leaveFadeA = 1 - smooth(0.2, 1, t);
    if (t >= 1) (arriving = 0), (leaveFadeA = 0);
  }
  // at the wall, after lifting the finger: a new press on the left leaves the room (parallax: no wall,
  // reaching the screen's left edge leaves)
  else if (!sitting && started && input < 0 && tutorialStep() === "done" && (PARALLAX || wallPassed || wallDone) && hero.x <= wallX() + 0.01) {
    leaving = now;
    if (!wallDone) localStorage.setItem(KEY + "wallDone", "1"); // the wall only stops the first time
    wallDone = true;
  }
  // the wall before the left exit: walking left stops there, the finger must be lifted and put back to go on
  else if (!PARALLAX && !sitting && started && input < 0 && tutorialStep() === "done" && !wallPassed && !wallDone && hero.x > wallX() && hero.x + input * SPEED * dt <= wallX()) {
    hero.x = wallX();
    input = 0;
    $("left").classList.remove("held");
    wallPassed = true; // the next press goes on
    wallSeen = true; // the left arrow stops blinking
  }
  // move
  else if (!sitting && started && input) {
    // with a world video, stop half a screen from its edges so it always fills the screen
    // (a parallax scene open on the right: up to the ground's edge there)
    const edge = vw0 ? 0.15 : 0.1,
      right = world?.def.openRight || edge;
    hero.x = Math.max(edge, Math.min(worldW - right, hero.x + input * SPEED * dt));
    // first visit: free to walk both ways, but no exit before the exercises are set
    // (parallax: the walk stops at the signpost, where they are set)
    if (tutorialStep() !== "done") hero.x = Math.max(hero.x, PARALLAX ? CONFIG_X : wallX());
    hero.dir = input;
    if (input > 0 && hero.x > wallX() + 0.1) wallPassed = false; // the wall stops again next time
  }
  // resting in the water: standing still in it (idle); on the bench: seated
  hero.state = sitting ? "sit" : (input && started) || arriving ? "walk" : "idle"; // seated on the bench or in the water
  $("sit").hidden = calibStep
    ? !!calib // parallax, first visit: only "Calibrate", until it starts
    : // (first visit too: "Guided breathing" is offered before the exercises are set)
      crisis || menuOpen || leaving || arriving || (!sitting && !nearBench()) ||
    // standing: only once the place's title has fully faded in (after the launch check)
    (!sitting && (detecting || !greeted || (now - greeted) / 1000 < TITLE_IN_S)) ||
    // changing the refuge: fades out with the place's text as the place goes through black, back with it
    (!sitting && refugeVeil.a >= 1);
  if (!sitting)
    $("sit-text").textContent = calibStep ? "Calibrate" : nearSpot()?.id === CONFIG_ID ? "Configure" : "Guided breathing";
  // first visit: both arrows, the one towards the next step blinks (left to define the symptoms, then right to
  // the bench), labels at the fountain
  const tut = tutorialStep();
  $("left").hidden = $("right").hidden = false;
  const nearBenchText = Math.abs(hero.x - benchX()) < 0.25; // the bench's text is showing
  if (nearBenchText) benchReached = true;
  if (input < 0 || hero.x <= wallX() + 0.01) leftHint = false;
  if (tut === "symptoms" && Math.abs(hero.x - CONFIG_X) < 0.25) configReached = true;
  $("left").classList.toggle("blink", leftHint || (tut === "symptoms" && !configReached)); // parallax: towards the settings
  $("right").classList.toggle("blink", tut === "bench" && !benchReached); // stops once the text is there
  document.body.classList.toggle("near-bench", nearBenchText);
  // the main spot: the fountain (or, in parallax, the bench when there is no fountain)
  const mainId = PARALLAX ? mainSpot().id : "water";
  const atFountain = nearSpot()?.id === mainId && !sitting;
  const nearWater = Math.abs(hero.x - (restSpots().find((r) => r.id === mainId)?.x ?? -9)) < 0.25;
  document.body.classList.toggle("at-fountain", !sitting && !input && !leaving && tut === "done" && nearWater);
  // biodata (crisis detection) only once the exercises are defined, from the second visit on
  if (detecting && !atFountain) detecting = now; // only decided at the centre
  else if (detecting) {
    Bio.step(dt);
    if ((now - detecting) / 1000 > DETECT_S) {
      detecting = 0;
      Bio.stop();
      if (Bio.crisis) startCrisis();
      else greeted = now;
    }
  }
  checkDark += ((detecting ? 1 : 0) - checkDark) * Math.min(1, dt / 0.8);
  document.body.classList.toggle("checking", !!detecting); // the arrows can't be used (game.css)
  document.body.style.setProperty("--check", checkDark.toFixed(3)); // they fade back in as it lifts
  // texts near the spots (fade with distance), not while resting
  {
    let best = null,
      bd = 9;
    for (const sy of sayings()) {
      if (sy.at === "bench" && benchTextDone && !PARALLAX) continue;
      const x =
        sy.at === "left" ? (PARALLAX ? CONFIG_X : WALL_X)
        : sy.at === "bench" ? benchX()
        : sy.at === "main" ? mainSpot().x
        : restSpots().find((r) => r.id === "water")?.x;
      if (x == null) continue;
      const d = Math.abs(hero.x - x);
      if (d < bd) (bd = d), (best = sy);
    }
    const soft = greeted ? smooth(0, TITLE_IN_S, (now - greeted) / 1000) : 0; // slow fade-in after the check
    // parallax: the signpost's text comes and goes with "Configure" (same range)
    const near = PARALLAX && best?.at === "left" ? (bd < CONFIG_RANGE ? 1 : 0) : 1 - smooth(0.1, 0.25, bd);
    const a = sitting || menuOpen || detecting || crisis ? 0 : near * soft;
    // changing the refuge (parallax): the text fades out and in with the place
    const veilK = 1 - smooth(0, 1, refugeVeil.a);
    say(best?.text, a * veilK);
    // standing, the action above the head ("Guided breathing", "Configure") fades away with the text, at the same
    // pace: walking off (same distance fade) and changing the refuge
    const spot = nearSpot();
    const spotNear =
      !spot || spot.range ? 1 : 1 - smooth(0.1, 0.25, Math.abs(hero.x - spot.x)); // ("Configure": as its text)
    $("sit").style.opacity = sitting || calibStep ? "" : (spotNear * veilK).toFixed(3);
    // parallax: under the main spot's and the bench's texts, ‹ Change refuge › (usable once the text is there)
    // it fades with the text (inside it), and can be tapped once the text is mostly there
    const pick = PARALLAX && (best?.at === "main" || best?.at === "bench") && !leaving && !arriving;
    document.body.classList.toggle("say-main", pick);
    document.body.classList.toggle("say-pick-on", pick && a > 0.5 && !refugeVeil.to);
  }

  // breathe
  const training = sitting && !menuOpen; // seated on the bench with its menu open: no guide
  const b = training ? breath(now) : { lungs: 0, phase: null, s: 0 };
  let guideFade = 0;
  if (training) {
    // same rules as the refuges' screen: the light and the music follow progress (never back down);
    // if calm drops, only the guide (circle, text, sound, companions) comes back
    Bio.step(dt);
    glow = Math.max(glow, smooth(0.1, 0.8, Bio.stab));
    musicLvl = Math.max(musicLvl, Math.min(smooth(0.05, 0.9, Bio.stab), musicLvl + MUSIC_RISE * dt));
    guideFade = 1 - 0.85 * smooth(0.35, 1, Bio.calm);
    const cue = $("cue");
    if (b.phase) cue.dataset.phase = b.phase; // "in" / "out" cross-fade (game.css)
    if (b.phase) calmTime += dt * seatCalm;
    cueGone = Math.max(cueGone, smooth(0.5, 0.9, Bio.stab), smooth(CUE_CALM_S[0], CUE_CALM_S[1], calmTime));
    cue.style.opacity = b.phase ? guideFade * (1 - cueGone) : 0;
    if (b.phase) {
      const ahead = breath(now + BreathVoice.lead() * 1000); // computed ahead to be heard in sync
      if (ahead.phase) BreathVoice.update(ahead, guideFade * (1 - MUSIC_DUCK * musicLvl));
      Companion.update(b, guideFade, $("dim")); // brightness, vibration, flashlight, Glyph
    }
    const pct = (x) => Math.round(x * 100) + " %";
    Settings.readout(
      Bio.readout() + (b.c ? `\nGuide ${(60 / b.c).toFixed(1)}/min` : "") + `\nOut of crisis ${pct(seatCalm)} (${Math.round(calmTime)} s)  ·  text ${pct(1 - cueGone)}  ·  light ${pct(glow)}  ·  music ${pct(musicLvl)}  ·  guide ${pct(guideFade)}`);
  }
  drawGuide(b, guideFade * (1 - smooth(0.85, 0.95, Bio.calm)));
  $("better").classList.toggle("on", !!b.phase); // crisis: "I feel better" fades in with the circle
  seat += ((training ? 1 : 0) - seat) * Math.min(1, dt / 1.5);
  if (training) seatCalm = Math.max(seatCalm, smooth(SEAT_CALM[0], SEAT_CALM[1], Bio.state ?? 0));
  const seatDark = seat * (1 - seatCalm); // the crisis' darkness and silence
  // music (or the video's own sound): soft while walking, rises with progress; breathing, it starts from silence
  // leaving for the cliff / coming back: it fades out and in with the black (the cliff has its own sound)
  const snd = refugeSnd(),
    vol =
      Settings.muted || refugeVeil.to ? 0 : Settings.musicVolume * ((0.25 + 0.55 * musicLvl) * (1 - seatDark) + 0.8 * musicLvl * seatDark) * (1 - leaveFadeA);
  // changing the refuge: the music fades out with the place (then rises again as usual)
  if (started && snd) snd.volume += (vol - snd.volume) * Math.min(1, refugeVeil.to ? (3 * dt) / REFUGE_FADE_S : dt);

  // camera centred on the hero
  const unit = H,
    viewW = W / unit,
    // the character stays in the middle of the screen; a bounded world stops scrolling at its edges
    // (centred if the screen is wider than it)
    cam0 = bounded() ? sceneCam(world || { w: worldW }, hero.x, viewW) : hero.x - viewW / 2,
    // parallax: on the left, the camera stops with the settings' signpost in the middle (never past the right edge)
    camMax = bounded() ? sceneCam(world || { w: worldW }, Infinity, viewW) : Infinity,
    cam = PARALLAX ? Math.max(cam0, Math.min(camLeft(), camMax)) : cam0;
  const gy = place.ground * H,
    sx = (wx) => (wx - cam) * unit;

  drawBackground(cam, unit, now, b.lungs);

  // bench (unless it is part of the place's pictures)
  if (place.ownBench && world) {
    // already drawn
  } else if (img.bench) {
    const bh = HERO_H * H * 0.6,
      bw = (bh * img.bench.width) / img.bench.height;
    ctx.drawImage(img.bench, sx(benchX()) - bw / 2, gy - bh, bw, bh);
  } else {
    ctx.fillStyle = "#3a3f4f";
    ctx.fillRect(sx(benchX()) - 50, gy - 30, 100, 8);
  }
  // parallax: the signpost in the middle of the settings spot, standing on the ground
  if (PARALLAX && img.sign) {
    const ph = HERO_H * H * 1.6,
      pw = (ph * img.sign.width) / img.sign.height;
    ctx.drawImage(img.sign, sx(CONFIG_X) - pw / 2, gy - ph, pw, ph);
  }

  // breathing light: a soft halo around the rest spot that swells with the guide
  if (training) {
    const rx = restAt === "water" ? hero.x : benchX();
    const r = H * (0.18 + 0.1 * b.lungs + 0.25 * glow);
    const halo = ctx.createRadialGradient(sx(rx), gy - H * 0.08, 0, sx(rx), gy - H * 0.08, r);
    halo.addColorStop(0, `rgba(255,236,200,${0.1 + 0.15 * b.lungs + 0.15 * glow})`);
    halo.addColorStop(1, "rgba(255,236,200,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, W, H);
  }

  // hero (seated: raised onto the bench seat)
  const hh = HERO_H * H * (PARALLAX ? PARALLAX_SCALE : 1);
  // wading: the feet go down in the spring, smoothly from each bank
  const wt = place.water;
  let sink = 0,
    lift = 0;
  if (wt && (hero.state !== "sit" || restAt === "water")) {
    const u = (hero.x / worldW - wt.from) / (wt.to - wt.from);
    if (u > 0 && u < 1) sink = Math.sin(u * Math.PI) * wt.depth * H; // wades in and out gradually
  }
  if (hero.jump) {
    const t = (now - hero.jump) / 1000 / JUMP_S;
    if (t >= 1) hero.jump = 0;
    else {
      lift = Math.sin(t * Math.PI) * JUMP_H * H;
      sink *= 1 - t; // leaves the water during the hop
      const f = img.jump.length ? img.jump[Math.min(img.jump.length - 1, Math.floor(t * img.jump.length))] : null;
      if (f) {
        const w = (hh * f.width) / f.height;
        ctx.save();
        ctx.translate(sx(hero.x), gy + sink - lift);
        ctx.scale(hero.dir, 1);
        ctx.drawImage(f, -w / 2, -hh, w, hh);
        ctx.restore();
        sink = -1; // drawn: skip the normal drawing below
      }
    }
  }
  if (sink < 0) {
    // jumping: already drawn
  } else if (sink > 0) {
    // above the surface: as usual; under it: veiled (drawn again with low alpha, clipped).
    // parallax: the legs show dimly through the water (it is opaque in the picture), no light ring
    const sy = (wt.surface || place.ground) * H;
    const draw = () =>
      hero.state === "sit"
        ? drawSprite(img.sit.length ? img.sit : img.idle, 5, sx(hero.x), gy + sink, hh * SIT_SCALE, hero.dir, now)
        : hero.state === "walk"
        ? drawSprite(img.walk, 12, sx(hero.x), gy + sink, hh, hero.dir, now)
        : drawSprite(img.idle, 6, sx(hero.x), gy + sink, hh, hero.dir, now);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, sy);
    ctx.clip();
    draw();
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, sy, W, H);
    ctx.clip();
    ctx.globalAlpha = PARALLAX ? 0.3 : 0.25;
    draw();
    ctx.restore();
    // a soft light ring on the surface around the legs
    if (!PARALLAX) {
      const ring = ctx.createRadialGradient(sx(hero.x), gy, 0, sx(hero.x), gy, hh * 0.5);
      ring.addColorStop(0, "rgba(235,240,255,0.35)");
      ring.addColorStop(1, "rgba(235,240,255,0)");
      ctx.fillStyle = ring;
      ctx.fillRect(sx(hero.x) - hh * 0.5, gy - hh * 0.08, hh, hh * 0.16);
    }
  } else if (hero.state === "sit") {
    const seat = place.ownBench && world ? place.seat * H : hh * 0.12; // raised onto the seat
    drawSprite(img.sit.length ? img.sit : img.idle, 5, sx(hero.x), gy - seat, hh * SIT_SCALE, hero.dir, now);
  }
  else if (hero.state === "walk") drawSprite(img.walk, 12, sx(hero.x), gy, hh, hero.dir, now);
  else drawSprite(img.idle, 6, sx(hero.x), gy, hh, hero.dir, now);

  drawProps(cam, unit, true, b.lungs);
  if (world) drawScene(ctx, W, H, world, cam, now, true, glow);

  // the place's light breathes all the time (4 s in / 6 s out), a little behind (smoothed ~1.2 s);
  // while resting it follows the guide itself
  const clock = sitting ? b.lungs : ambientLungs(now);
  amb += (clock - amb) * Math.min(1, dt / 1.2);
  // darkness lifts as calm is gained, a little more on each inhale; none once fully lit
  // (darker during the launch check: CHECK_DARK)
  // breathing: almost black at first, the light opens with progress and, once it has started, with each breath
  // of the guide (none at the start: only the guide moves)
  const breathK = smooth(0, 0.15, glow),
    light = training ? Math.max(0, Math.min(1, glow + BREATH_LIGHT * (b.lungs - 0.5) * breathK)) : glow,
    ambK = 1 - seatDark * (1 - breathK); // the breathing light, faded out in a crisis' dark start
  ctx.fillStyle = `rgba(0,0,0,${Math.max(0, (DARK + CHECK_DARK * checkDark + SEAT_DARK * seatDark - 0.12 * amb * ambK) * (1 - light))})`;
  ctx.fillRect(0, 0, W, H);
  // strong vignette around the character; in a crisis it almost hides the centre, and opens with calm
  const vig = crisis ? 1 - 0.75 * light : sitting ? 0.9 - 0.5 * light : 0.6 + 0.25 * checkDark;
  drawVignette(sx(hero.x), gy - hh * 0.5, vig, (sitting ? amb * 2 : amb) * ambK); // opens on each inhale while breathing
  heroScreenX = sx(hero.x) / W;
  // the action ("Guided breathing", "Configure", "Get up") floats above the character's head
  heroBox = { x: sx(hero.x), top: gy - hh * (sitting ? 0.95 : 1.05), bottom: gy, w: hh * 0.7 };
  // parallax, seated: "Get up" at the bottom of the screen (out of the guide's way), otherwise above the head
  const low = PARALLAX && sitting && !menuOpen;
  $("sit").classList.toggle("low", low);
  $("sit").style.left = (low ? W / 2 : heroBox.x) + "px";
  $("sit").style.top = (low ? H : heroBox.top) + "px";
  // changing the refuge (parallax): only the place goes through black, the guide and its text stay
  refugeVeil.a = Math.max(0, Math.min(1, refugeVeil.a + (refugeVeil.to ? 1 : -1) * (dt / REFUGE_FADE_S)));
  if (refugeVeil.a > 0) {
    ctx.fillStyle = `rgba(0,0,0,${smooth(0, 1, refugeVeil.a)})`;
    ctx.fillRect(0, 0, W, H);
  }
  if (leaveFadeA > 0) {
    ctx.fillStyle = `rgba(0,0,0,${leaveFadeA})`;
    ctx.fillRect(0, 0, W, H);
    if (!PARALLAX) drawSprite(img.walk, 12, sx(hero.x), gy, hh, hero.dir, now); // parallax: it fades out / in with the place
  }

  requestAnimationFrame(frame);
}

/* ---------- vignette ---------- */
// strength 0 → 1 (1 = only a small opening left), breathing: opens a little on each inhale
function drawVignette(cx, cy, strength, lungs) {
  const inner = H * (0.55 - 0.47 * strength + 0.06 * lungs),
    outer = Math.max(W, H) * (0.9 - 0.35 * strength);
  const g = ctx.createRadialGradient(cx, cy, Math.max(4, inner), cx, cy, Math.max(inner + 10, outer));
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, `rgba(0,0,0,${0.55 + 0.43 * strength})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

/* ---------- bench menu (style of the game's options menu) ---------- */
let menuOpen = false;
const REFUGES = PLACES.map((p) => ({ id: p.id, name: p.name }));
const Z = (id, name, img) => ({ id, name, img: img && "bench/zones/" + img + ".jpg" });
const NONE = { id: "none", name: "None" };
const DIZZY = [
  Z("howling-cliffs", "Howling Cliffs", "dizzy_cliffs"),
  Z("crown", "Hallownest's Crown", "dizzy_crown2"),
  Z("abyss", "The Abyss", "dizzy_abyss2"),
  Z("kingdoms-edge", "Kingdom's Edge", "dizzy_edge2"),
  Z("watchers-spire", "Watcher's Spire", "dizzy_spire"),
  NONE,
];
// places of the game for each symptom's exercise (zones from the symptom analysis); all dizzy places use the cliff fall for now
const SYMPTOM_PLACES = {
  dizzy: DIZZY,
  heart: [Z("mantis", "Mantis Lords", "heart_mantis2"), Z("grimm", "Troupe Master Grimm", "heart_grimm2"), Z("colosseum", "Colosseum of Fools", "heart_colosseum"), NONE],
  breath: [Z("deepnest", "Deepnest tunnels", "breath_tunnels"), Z("waterways", "Royal Waterways", "breath_waterways"), Z("unn", "Lake of Unn", "breath_unn2"), NONE],
  muscles: [Z("white-palace", "White Palace", "tension_white3"), Z("fungal", "Fungal Wastes", "breath_fungal"), NONE],
  hyper: [Z("path-of-pain", "Path of Pain", "tension_pop"), Z("nosk", "Nosk", "heart_nosk"), NONE],
  heat: [Z("crossroads", "Infected Crossroads", "heat_crossroads"), Z("hive", "The Hive", "heat_hive"), Z("crystal-peak", "Crystal Peak", "tension_crystal2"), Z("kingdoms-edge", "Kingdom's Edge", "dizzy_edge"), NONE],
  throat: [Z("basin", "Ancient Basin", "throat_basin"), Z("abyss", "The Abyss", "throat_abyss"), NONE],
  nausea: [Z("grubfather", "Grubfather", "nausea_grubs1"), Z("grubfather-2", "Grubfather (Grimmchild)", "nausea_grubs2"), Z("deepnest", "Deepnest", "breath_tunnels"), Z("traitor", "Queen's Gardens", "tension_traitor"), NONE],
  dereal: [Z("dream", "Dream Realm", "dereal_dream"), Z("godhome", "Godhome", "dereal_godhome"), NONE],
};
// parallax: only the places drawn in parallax
const DIZZY_PARALLAX = [Z("howling-cliffs", "Howling Cliffs", "dizzy_cliffs")];
const REFUGES_PARALLAX = [
  Z("hot-spring-parallax", "Hot Spring in Deepnest", "refuge_hotspring"),
  Z("city-parallax", "City of Tears, with Quirrel", "refuge_quirrel"),
];
const dizzyPlaces = () => (PARALLAX ? DIZZY_PARALLAX : DIZZY);
// refuges of the analysis; only the ones in PLACES can be entered for now
const REFUGE_ZONES = [
  Z("hot-spring", "Hot Spring in Deepnest", "refuge_hotspring"),
  Z("quirrel", "Quirrel's bench, City of Tears", "refuge_quirrel"),
  Z("greenpath", "Greenpath", "refuge_greenpath"),
  Z("pleasure-house", "Pleasure House", "refuge_pleasure"),
  Z("queens-gardens", "Queen's Gardens", "refuge_queens"),
  Z("blue-lake", "Blue Lake", "refuge_bluelake"),
];
// full screen carousel to see and choose the place of one symptom
// zoneSy = { title, opts, can(o) -> playable?, choose(o) }
let zoneSy = null,
  zoneI = 0;
function openZones(title, opts, curId, choose, can = () => true) {
  zoneSy = { title, opts, choose, can };
  zoneI = Math.max(0, opts.findIndex((o) => o.id === curId));
  renderZone();
  $("zones").classList.add("open");
}
function renderZone() {
  const { opts, title, can } = zoneSy,
    o = opts[zoneI];
  $("zones-title").textContent = title;
  $("zones-img").style.backgroundImage = o.img ? `url(${o.img})` : "none";
  $("zones-name").textContent = o.name;
  $("zones-dots").innerHTML = opts.map((_, i) => `<i class="${i === zoneI ? "on" : ""}"></i>`).join("");
  const ok = can(o);
  $("zones-choose").disabled = !ok;
  $("zones-choose").textContent = ok ? "Choose" : "Not playable yet";
}
function stepZone(k) {
  const n = zoneSy.opts.length;
  zoneI = (zoneI + k + n) % n;
  renderZone();
}
$("zones-prev").onclick = () => stepZone(-1);
$("zones-next").onclick = () => stepZone(1);
$("zones-choose").onclick = () => {
  const o = zoneSy.opts[zoneI];
  if (!zoneSy.can(o)) return;
  zoneSy.choose(o);
  $("zones").classList.remove("open");
  zoneSy = null;
  renderMenu();
};
{
  let sx = null;
  $("zones-img").addEventListener("pointerdown", (e) => (sx = e.clientX));
  $("zones-img").addEventListener("pointerup", (e) => {
    if (sx != null && Math.abs(e.clientX - sx) > 40) stepZone(e.clientX < sx ? 1 : -1);
    sx = null;
  });
}
addEventListener("keydown", (e) => {
  if (!zoneSy) return;
  if (e.key === "ArrowLeft") stepZone(-1);
  else if (e.key === "ArrowRight") stepZone(1);
  else if (e.key === "Enter" || e.key === " ") $("zones-choose").click();
  else if (e.key === "Escape") ($("zones").classList.remove("open"), (zoneSy = null));
  else return;
  e.preventDefault();
  e.stopImmediatePropagation();
}, true);
let draftOrder = [],
  draftPlaces = {};
function placesOf() {
  try {
    return JSON.parse(localStorage.getItem(KEY + "places")) || {};
  } catch {
    return {};
  }
}
function renderMenu() {
  const list = $("menu-rows");
  list.innerHTML = "";
  const arrows = (value, onStep) => {
    const wrap = document.createElement("span");
    wrap.className = "menu-pick";
    wrap.innerHTML = `<button class="menu-arrow" aria-label="Previous"><img src="bench/ui/pointer.png" alt="" /></button>
      <span class="menu-value">${value}</span>
      <button class="menu-arrow next" aria-label="Next"><img src="bench/ui/pointer.png" alt="" /></button>`;
    const [prev, next] = wrap.querySelectorAll("button");
    prev.onclick = () => (onStep(-1), renderMenu());
    next.onclick = () => (onStep(1), renderMenu());
    return wrap;
  };
  // refuge (the place for coming back to calm); parallax: changed standing, under the place's text instead
  const refuges = REFUGE_ZONES,
    rz = refuges.find((r) => r.id === place.id) || { name: place.name };
  const r0 = document.createElement("div");
  r0.className = "menu-row";
  r0.innerHTML = `<span class="menu-label">Refuge</span>`;
  const rp = document.createElement("button");
  rp.className = "zone-pick";
  rp.innerHTML = (rz.img ? `<span class="zone-thumb" style="background-image:url(${rz.img})"></span>` : "") + `<span>${rz.name}</span>`;
  rp.onclick = () => openZones("Refuge", refuges, place.id, (o) => switchRefuge(o.id), (o) => PLACES.some((q) => q.id === o.id));
  r0.appendChild(rp);
  if (!PARALLAX) list.appendChild(r0);
  const sep = document.createElement("p");
  sep.className = "menu-hint";
  sep.textContent = "Tap your symptoms in the order you want to train them (start with the one that scares you least).";
  list.appendChild(sep);
  // symptoms, all can be put in the order (parallax: only dizziness has a place to choose, the others none yet)
  for (const sy of SYMPTOMS) {
    const i = draftOrder.indexOf(sy.id),
      opts = PARALLAX ? (sy.id === "dizzy" ? DIZZY_PARALLAX : null) : SYMPTOM_PLACES[sy.id];
    const row = document.createElement("div");
    row.className = "menu-row symptom" + (i < 0 ? " off" : "");
    const name = document.createElement("button");
    name.className = "menu-label rank-name";
    name.innerHTML = `<span class="rank-num">${i < 0 ? "" : i + 1}</span>${sy.name}`;
    name.onclick = () => {
      if (i < 0) draftOrder.push(sy.id);
      else draftOrder.splice(i, 1);
      renderMenu();
    };
    row.appendChild(name);
    if (opts) {
      const cur = Math.max(0, opts.findIndex((o) => o.id === draftPlaces[sy.id])),
        pick = document.createElement("button");
      pick.className = "zone-pick";
      pick.innerHTML = (opts[cur].img ? `<span class="zone-thumb" style="background-image:url(${opts[cur].img})"></span>` : "") + `<span>${opts[cur].name}</span>`;
      pick.onclick = () => openZones(sy.name, opts, draftPlaces[sy.id], (o) => (draftPlaces[sy.id] = o.id));
      row.appendChild(pick);
    }
    list.appendChild(row);
  }
  $("menu-close").disabled = !draftOrder.length;
}
function openMenu() {
  menuOpen = true;
  // seated on the bench while the menu is open (no breathing guide); parallax: standing on the left
  if (!PARALLAX) (hero.x = benchX()), (sitting = true), (restAt = "bench");
  draftOrder = (store.order || []).slice(); // nothing chosen before the first Validate (or after a reset)
  draftPlaces = { dizzy: store.dizzy, ...placesOf() };
  renderMenu();
  $("menu").classList.add("open");
  document.body.classList.add("panel-open");
  if (!PARALLAX) document.body.classList.add("sitting");
}
function closeMenu() {
  benchTextDone = true; // its text does not come back after the menu
  menuOpen = false;
  sitting = false;
  restAt = null;
  $("menu").classList.remove("open");
  document.body.classList.remove("sitting", "panel-open");
}
// Validate: saves the order and the places, then back to the fountain
$("menu-close").onclick = () => {
  store.order = draftOrder.slice();
  localStorage.setItem(KEY + "places", JSON.stringify(draftPlaces));
  store.dizzy = draftPlaces.dizzy || "howling-cliffs";
  closeMenu(); // stays at the bench
  leftHint = true;
  // parallax: the signpost's text (now the exit's) and "Configure" stay, no slow fade-in again
  if (!PARALLAX) greeted = performance.now();
};
async function switchRefuge(id) {
  const p = PLACES.find((q) => q.id === id);
  if (!p || p === place) return;
  const keep = hero.x / worldW;
  await setPlace(p);
  hero.x = place.benchX * worldW;
  void keep;
  history.replaceState(null, "", PARALLAX ? "?parallax" : "?place=" + id);
}

// parallax, standing: ‹ › under the place's text change the refuge (nothing on screen while breathing seated).
// The change is smooth: the place fades to black (eased, REFUGE_FADE_S) with its music, the new place and its
// music fade in the same way; the knight goes to its main spot
const REFUGE_FADE_S = 1.2;
const refugeVeil = { a: 0, to: 0 }; // black over the place: current 0 → 1, target
async function changeRefuge(k) {
  const list = REFUGES_PARALLAX,
    n = list.length,
    i = Math.max(0, list.findIndex((r) => r.id === place.id)),
    next = PLACES.find((p) => p.id === list[(i + k + n) % n].id);
  if (!next || next === place || refugeVeil.to) return;
  refugeVeil.to = 1;
  await new Promise((ok) => setTimeout(ok, REFUGE_FADE_S * 1000 + 150));
  await setPlace(next);
  localStorage.setItem(KEY + "refuge", next.id);
  hero.x = mainSpot().x; // at its main spot (fountain or bench)
  refugeVeil.to = 0;
}
$("say-prev").onclick = () => changeRefuge(-1);
$("say-next").onclick = () => changeRefuge(1);

/* ---------- parallax, first visit: the calibration ---------- */
// "Save as refuge" opens the place with no interface, only "Calibrate" above the knight. The person breathes normally
// for the calibration length (settings) while the resting values are read (SimData only, as in "Create your
// refuge"); then the place's title and the arrows fade in, and the tutorial goes on at the signpost
let calib = null; // { t0, samples, ts } while it runs
function startCalibration() {
  if (calib) return;
  calib = { t0: performance.now(), samples: [], ts: 0 };
  Bio.probe(); // connects to SimData if it runs
  $("calib-bar").firstElementChild.style.width = "0";
  document.body.classList.add("calibrating");
}
function stepCalibration(now) {
  const k = Math.min(1, (now - calib.t0) / 1000 / Settings.calibS);
  $("calib-bar").firstElementChild.style.width = (k * 100).toFixed(1) + "%";
  if (now - calib.ts > 200) {
    calib.ts = now;
    const sample = Bio.sample();
    if (sample) calib.samples.push(sample);
  }
  if (k < 1) return;
  saveBaseline(calib.samples);
  calib = null;
  localStorage.setItem(KEY + "calibrated", "1");
  document.body.classList.remove("calibrate", "calibrating"); // the interface fades in
  greeted = now; // then the place's title
}
// resting values (SimData only, not saved with the simulation); not used yet
function saveBaseline(samples) {
  if (!samples.length) return;
  const mean = (k) => {
    const v = samples.map((s) => s[k]).filter((x) => typeof x === "number" && !isNaN(x));
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const cycle = mean("cycle");
  localStorage.setItem(
    KEY + "baseline",
    JSON.stringify({ bpm: mean("bpm"), coh: mean("coh"), rmssd: mean("rmssd"), rate: cycle ? 60 / cycle : null, at: Date.now() }),
  );
}

/* ---------- launch: crisis or free walk ---------- */
// a crisis comes from the launch check (Bio.crisis); ?crisis=1 in the address, or the K key, forces one
function startCrisis() {
  detecting = 0;
  crisis = true;
  document.body.classList.add("crisis");
  const w = PARALLAX ? mainSpot() : restSpots().find((r) => r.id === "water");
  if (w) hero.x = w.x;
  if (!sitting) {
    sitting = false;
    toggleSitAt(w ? w.id : "water");
  }
}
function toggleSitAt(id) {
  const spot = restSpots().find((r) => r.id === id);
  if (!spot) return;
  hero.x = spot.x;
  toggleSit();
}
$("better").onclick = () => {
  crisis = false;
  greeted = performance.now();
  document.body.classList.remove("crisis");
  if (sitting) toggleSit();
};
window.addEventListener("keydown", (e) => {
  if (e.key === "k" || e.key === "K") startCrisis();
});

/* ---------- exposure room (black, the character alone) ---------- */
const expo = { x: 0, w: 3, stations: [] };
function expoLayout() {
  const order = (store.order || []).filter((id) => SYMPTOMS.some((s) => s.id === id));
  expo.stations = order.map((id, i) => ({ id, name: SYMPTOMS.find((s) => s.id === id).name, x: 0 }));
  expo.w = 1.2 + Math.max(1, expo.stations.length) * 0.9;
  // first symptom right at the entrance (its name shows on arrival), then every 0.9 towards the left
  expo.stations.forEach((st, i) => (st.x = expo.w - 0.55 - i * 0.9));
}
let expoCamOff = 0, // camera offset (world units) easing to 0: the character keeps its screen place on arrival
  expoAuto = 0; // keeps walking on its own until this time (ms), right after the refuge
function enterExpo(fromFall, screenX) {
  if (sitting) toggleSit();
  mode = "expo";
  expoCamOff = screenX != null ? (0.5 - screenX) * (W / H) : 0;
  expoAuto = screenX != null ? performance.now() + 900 : 0;
  document.body.classList.add("expo");
  say(null, 0);
  expoLayout();
  hero.x = fromFall ? fromFall : expo.w - 0.3;
  hero.dir = -1;
  input = 0;
}
function leaveExpo() {
  mode = "refuge";
  document.body.classList.remove("expo");
  closeRank();
  hero.x = 0.3;
  hero.dir = 1;
  input = 0;
}
function drawExpo(now, dt) {
  const auto = !input && now < expoAuto ? -1 : 0;
  if (auto) hero.x = Math.max(0.3, hero.x - SPEED * dt);
  expoCamOff *= Math.exp(-dt / 0.8);
  if (started && input && !rankOpen) {
    hero.x = Math.max(0.3, hero.x + input * SPEED * dt);
    hero.dir = input;
    if (input > 0 && hero.x >= expo.w - 0.15) return leaveExpo();
  }
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);
  const viewW = W / H,
    cam = hero.x - viewW / 2 + expoCamOff,
    sx = (wx) => (wx - cam) * H,
    gy = place.ground * H, // same height as in the refuge
    hh = HERO_H * H,
    walking = (input && started) || auto;
  drawSprite(walking ? img.walk : img.idle, walking ? 12 : 6, sx(hero.x), gy, hh, hero.dir, now);
  // the symptom's name fades in when the character comes near
  let best = null,
    bd = 9;
  for (const st of expo.stations) {
    const d = Math.abs(hero.x - st.x);
    if (d < bd) (bd = d), (best = st);
  }
  say(best?.name, rankOpen ? 0 : 1 - smooth(0.12, 0.3, bd));
  // reaching the dizziness spot: the fall
  const dz = expo.stations.find((st) => st.id === "dizzy");
  if (dz && hero.x < dz.x - 0.12) enterFall(dz.x);
}

/* ---------- ranking panel ---------- */
let rankOpen = false,
  rankDraft = [];
function openRank() {
  rankOpen = true;
  rankDraft = (store.order || []).slice();
  renderRank();
  $("rank").classList.add("open");
  document.body.classList.add("panel-open");
}
function closeRank() {
  rankOpen = false;
  $("rank").classList.remove("open");
  document.body.classList.remove("panel-open");
}
function renderRank() {
  const ul = $("rank-list");
  ul.innerHTML = "";
  for (const s of SYMPTOMS) {
    const i = rankDraft.indexOf(s.id);
    const li = document.createElement("button");
    li.className = "rank-item" + (i < 0 ? " off" : "");
    li.innerHTML = `<span class="rank-num">${i < 0 ? "" : i + 1}</span><span>${s.name}</span>`;
    // tap in order to rank; tap again to take it out (deactivated)
    li.onclick = () => {
      if (i < 0) rankDraft.push(s.id);
      else rankDraft.splice(i, 1);
      renderRank();
    };
    ul.appendChild(li);
  }
  $("rank-ok").disabled = !rankDraft.length;
}
$("rank-ok").onclick = () => {
  store.order = rankDraft.slice();
  closeRank();
  leaveExpo();
  const w = restSpots().find((r) => r.id === "water");
  if (w) hero.x = w.x; // back in the middle, at the fountain
  greeted = performance.now();
};
$("rank-reset").onclick = () => {
  rankDraft = [];
  renderRank();
};

/* ---------- fall (dizziness exercise) ----------
   walk on a few steps in the dark, the cliff appears (Gwen's picture, mirrored), the character
   walks off its edge and falls, then the picture freezes and the exercise is explained */
const CLIFF = {
  src: "bench/places/cliff/cliff-montage.png", // montage of Howling Cliffs pieces (tools/make-cliff.py)
  focusX: 0.62, // kept in view on a narrow screen (the edge and the character)
  ground: 0.495, // top of the cliff (share of the picture height)
  edge: 0.56, // its left edge (share of the picture width)
  start: 0.74, // where the character appears
  hero: 0.15, // character height (share of the picture height)
};
const DARK_S = 1.3, FADE_S = 0.7, FALL_G = 2.2; // dark walk (s), fade in (s), gravity (× screen height / s²)
let cliffPic = null;
let fall = null;
const GAP_S = 0.6, // short black between the corridor and the cliff (the character keeps walking)
  JUMP_V = 1.1; // jump speed up (× screen height / s)
// the refuge's own sound: its music, or its video's sound
const refugeSnd = () => (place.music ? music : place.video?.sound ? bgVideo : null);
/* the cliff's sound follows its scene on screen (fall.shown, 0 → 1: the same fades as the picture), the refuge's sound
   fades out meanwhile (it comes back with the refuge, see frame()); paused once silent */
function cliffSound(dt) {
  const on = mode === "fall" && fall,
    to = on && !Settings.muted ? Settings.musicVolume * CLIFF_VOL * (fall.shown || 0) : 0;
  if (on && started) {
    const r = refugeSnd();
    if (r) r.volume = Math.max(0, r.volume - r.volume * Math.min(1, 2 * dt));
  }
  if (to > 0 && cliffSnd.paused) cliffSnd.play().catch(() => {});
  cliffSnd.volume = Math.min(1, Math.max(0, cliffSnd.volume + (to - cliffSnd.volume) * Math.min(1, 3 * dt)));
  if (!to && !cliffSnd.paused && cliffSnd.volume < 0.005) (cliffSnd.volume = 0), cliffSnd.pause();
}
function enterFall(x) {
  mode = "fall";
  if (!cliffSnd.src) cliffSnd.src = "videos/hk-cliffs.m4a"; // an ambience recording (local copy, tools/fetch-videos.sh)
  fall = { t0: performance.now(), from: x, phase: "gap", ix: null, vx: 0, vy: 0, y: 0 };
  document.body.classList.remove("expo", "air", "still");
  document.body.classList.add("fall");
  $("sit").style.opacity = ""; // ("Jump": not faded with the place's texts)
  const dz = store.dizzy === "none" ? null : dizzyPlaces().find((d) => d.id === store.dizzy);
  $("fall-place").textContent = dz ? dz.name : "Dizziness";
  if (!cliffPic && !(PARALLAX && cliffScene)) loadImg(CLIFF.src).then((im) => (cliffPic = im));
}
// the person jumps off (button, space or up arrow): once in the air the arrows go
function jump() {
  if (!fall || fall.phase !== "cliff" || fall.back || (PARALLAX && cliffScene && !fall.near)) return; // parallax: from the edge only
  fall.phase = "air";
  fall.vy = -JUMP_V * H;
  fall.vx = -0.25 * H;
  input = 0;
  document.body.classList.add("air");
  $("sit").hidden = true;
}
function leaveFall() {
  document.body.classList.remove("fall", "still", "air");
  say(null, 0);
  leaveExpo();
  greeted = performance.now();
  input = 0;
  // straight into breathing in the fountain (parallax: the main spot), at the pace of the heart
  if (sitting) toggleSit();
  toggleSitAt(PARALLAX ? mainSpot().id : "water");
  paced = true;
}
// parallax: the cliff and the exercise's text fade to black first, then the refuge fades in (as leaving the refuge)
$("fall-back").onclick = () => {
  if (!(PARALLAX && cliffScene && fall)) return leaveFall();
  if (fall.out) return;
  fall.out = performance.now();
  document.body.classList.add("fall-out");
};
// walking right off the cliff's right edge (before jumping): back where the person came from, through black
const BACK_S = 0.9;
// parallax: the same fade as leaving the refuge (LEAVE_S, eased)
const backFade = (now) =>
  !fall.back ? 1
  : PARALLAX ? 1 - smooth(0.1, 1, (now - fall.back) / 1000 / LEAVE_S)
  : 1 - smooth(0, 1, (now - fall.back) / 1000 / BACK_S);
function backFromFall() {
  document.body.classList.remove("fall", "still", "air");
  const from = fall.from;
  fall = null;
  input = 0;
  // In game: back into the corridor, just right of the dizziness spot
  if (from != null) {
    enterExpo(from + 0.05);
    hero.dir = 1;
    return;
  }
  // parallax (no corridor): back into the refuge, walking in from the left edge
  leaveExpo();
  hero.x = wallX() - 0.2; // from just off the screen's left edge
  arriving = performance.now();
  leaveFadeA = 1;
  greeted = performance.now();
}
function drawFall(now, dt) {
  if (PARALLAX && cliffScene) return drawFallParallax(now, dt);
  const hh = HERO_H * H;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);
  // 1. a short black: the character walks on to the left and fades out
  fall.shown = 0;
  if (fall.phase === "gap") {
    const t = (now - fall.t0) / 1000;
    say(null, 0);
    ctx.globalAlpha = 1 - smooth(0, 0.35, t);
    drawSprite(img.walk, 12, W / 2 - t * SPEED * H, place.ground * H, hh, -1, now);
    ctx.globalAlpha = 1;
    $("sit").hidden = true;
    if (t > GAP_S && cliffPic) (fall.phase = "cliff"), (fall.t1 = now);
    return;
  }
  // the picture, covering the screen, kept around the cliff's edge
  const pw = cliffPic.width,
    ph = cliffPic.height,
    k = Math.max(W / pw, H / ph),
    ox = Math.min(0, Math.max(W - pw * k, W / 2 - CLIFF.focusX * pw * k)),
    oy = (H - ph * k) / 2,
    a = Math.min(1, (now - fall.t1) / 1000 / 0.5);
  fall.shown = a * backFade(now);
  ctx.globalAlpha = a * backFade(now);
  ctx.drawImage(cliffPic, ox, oy, pw * k, ph * k);
  const px = (ix) => ox + ix * pw * k,
    gy = oy + CLIFF.ground * ph * k,
    hk = CLIFF.hero * ph * k,
    ixRight = (W * 0.85 - ox) / (pw * k);
  if (fall.ix == null) fall.ix = Math.min(CLIFF.start, ixRight); // comes in on the right, walking
  if (fall.phase === "still") return (ctx.globalAlpha = 1);
  // 2. on the cliff: the person walks (left / right), up to the edge, and jumps when ready
  if (fall.phase === "cliff") {
    const mv = fall.back ? 1 : input || (a < 1 ? -1 : 0); // keeps walking on its own while it appears
    if (mv > 0 && !fall.back && fall.ix >= ixRight - 1e-6) fall.back = now; // the right edge: going back
    fall.ix = Math.max(CLIFF.edge, fall.back ? fall.ix + (SPEED * H * dt) / (pw * k) : Math.min(ixRight, fall.ix + (mv * SPEED * H * dt) / (pw * k)));
    if (mv < 0 && fall.ix <= CLIFF.edge) input = 0; // the edge: no further
    const nearEdge = !fall.back && fall.ix - CLIFF.edge < 0.08;
    $("sit").hidden = !nearEdge;
    $("sit-text").textContent = "Jump";
    $("sit").style.left = px(fall.ix) + "px";
    $("sit").style.top = gy - hk * 1.05 + "px";
    ctx.globalAlpha = backFade(now);
    drawSprite(mv ? img.walk : img.idle, mv ? 12 : 6, px(fall.ix), gy, hk, mv > 0 ? 1 : -1, now);
    ctx.globalAlpha = 1;
    if (backFade(now) <= 0) backFromFall();
    return;
  }
  ctx.globalAlpha = 1;
  // 3. in the air: up, then down into the void
  fall.vy += FALL_G * H * dt;
  fall.y += fall.vy * dt;
  fall.ix += (fall.vx * dt) / (pw * k);
  const frames = img.jump.length ? (fall.vy < 0 ? img.jump.slice(0, -3) : img.jump.slice(-3)) : img.idle;
  drawSprite(frames.length ? frames : img.jump, 10, px(fall.ix), gy + fall.y, hk, -1, now);
  // 4. gone below: the picture stays still and the exercise appears
  if (gy + fall.y - hk > H) {
    fall.phase = "still";
    document.body.classList.add("still");
  }
}

/* parallax: the cliff drawn in parallax (SCENES.cliffs in src/parallax.js). Leaving the refuge: a short black where the
   character is gone, then it stands at the right edge of the cliff scene; the person walks it to the edge
   themselves, "Jump" appears there, then the fall and the exercise as above */
let cliffScene = null;
// the scene and the character fade in from black, and out (back, "Back to the refuge"), as the refuge does:
// a black veil over it (its own drawing resets the canvas' alpha), LEAVE_S, eased
function drawFallParallax(now, dt) {
  const sc = cliffScene,
    def = SCENES.cliffs,
    hh = HERO_H * H;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);
  if (fall.phase === "gap") {
    say(null, 0);
    $("sit").hidden = true;
    // no black pause: the cliff fades in right after the refuge's fade-out
    fall.phase = "cliff";
    fall.t1 = now;
    fall.x = sc.w - 0.12; // at the right edge of the scene
    fall.dir = -1;
    input = 0;
    return;
  }
  const edgeX = def.edge * sc.w,
    gy = def.ground * H;
  let walking = false;
  if (fall.phase === "cliff" && input > 0 && !fall.back && fall.x >= sc.w - 0.1 - 1e-6) fall.back = now; // going back
  if (fall.back) {
    fall.x += SPEED * dt; // walks off the right edge while everything fades to black
    fall.dir = 1;
    walking = true;
  } else if (fall.phase === "cliff" && input) {
    const x = Math.max(edgeX, Math.min(sc.w - 0.1, fall.x + input * SPEED * dt));
    walking = x !== fall.x;
    fall.x = x;
    fall.dir = input;
  } else if (fall.phase === "air") {
    fall.vy += FALL_G * H * dt;
    fall.y += fall.vy * dt;
    fall.x += (fall.vx * dt) / H;
  }
  const cam = sceneCam(sc, fall.x, W / H),
    sx = (fall.x - cam) * H;
  drawScene(ctx, W, H, sc, cam, now, false, glow);
  if (fall.phase === "cliff") {
    drawSprite(walking ? img.walk : img.idle, walking ? 12 : 6, sx, gy, hh, fall.dir, now);
    fall.near = !fall.back && fall.x - edgeX < 0.12;
    $("sit").hidden = !fall.near;
    $("sit-text").textContent = "Jump";
    $("sit").style.left = sx + "px";
    $("sit").style.top = gy - hh * 1.05 + "px";
  } else if (fall.phase === "air") {
    const frames = img.jump.length ? (fall.vy < 0 ? img.jump.slice(0, -3) : img.jump.slice(-3)) : img.idle;
    drawSprite(frames, 10, sx, gy + fall.y, hh, -1, now);
    // gone below: the scene stays and the exercise appears
    if (gy + fall.y - hh > H) {
      fall.phase = "still";
      document.body.classList.add("still");
    }
  }
  drawScene(ctx, W, H, sc, cam, now, true, glow);
  const shown = smooth(0, 1, (now - fall.t1) / 1000 / LEAVE_S),
    out = fall.out ? smooth(0.1, 1, (now - fall.out) / 1000 / LEAVE_S) : 0,
    veil = 1 - shown * backFade(now) * (1 - out);
  fall.shown = 1 - veil;
  if (veil > 0) {
    ctx.fillStyle = `rgba(0,0,0,${veil})`;
    ctx.fillRect(0, 0, W, H);
  }
  if (backFade(now) <= 0) backFromFall();
  else if (out >= 1) {
    document.body.classList.remove("fall-out");
    leaveFall();
    refugeVeil.a = 1; // the refuge fades in from black (REFUGE_FADE_S, eased)
  }
}

(async () => {
  if (PARALLAX) loadImg("bench/places/sign-post.png").then((im) => (img.sign = im));
  if (PARALLAX) loadScene(SCENES.cliffs).then((s) => (cliffScene = s.layers.length ? s : null)); // ready for the exit
  [img.idle, img.walk, img.sit, img.bench, img.jump] = await Promise.all([
    loadAll(SPRITES.idle),
    loadAll(SPRITES.walk),
    loadAll(SPRITES.sit),
    loadImg(SPRITES.bench),
    loadAll(SPRITES.jump),
  ]);
  // the place chosen on the game choice (index.html#game), Hot Spring otherwise; parallax: its parallax Hot Spring
  const wanted = PARALLAX
    ? localStorage.getItem(KEY + "refuge") || "hot-spring-parallax"
    : new URLSearchParams(location.search).get("place");
  await setPlace(PLACES.find((p) => p.id === wanted) || PLACES[0]);
  if (PARALLAX) document.body.classList.add("parallax");
  // the main screen: the character in the fountain (parallax: or at the bench)
  const w = PARALLAX ? mainSpot() : restSpots().find((r) => r.id === "water");
  if (w) hero.x = w.x;
  if (new URLSearchParams(location.search).get("crisis") === "1") startCrisis();
  else if (tutorialStep() === "done") {
    detecting = performance.now();
    checkDark = 1; // dark from the first frame
    Bio.start(detecting, true); // launch check
  } else if (tutorialStep() === "calibrate") document.body.classList.add("calibrate"); // no interface yet
  else greeted = performance.now();
  $("back").href = "./index.html#" + (PARALLAX ? "parallax/" : "game/") + place.game;
  requestAnimationFrame(frame);
  // lift the black once the picture is there (or after 2.5 s anyway)
  const lift = () => {
    if (introDone) return;
    introDone = true;
    requestAnimationFrame(() => $("intro").classList.add("gone"));
  };
  if (place.video) {
    bgVideo.addEventListener("playing", lift, { once: true });
    bgVideo.addEventListener("seeked", lift, { once: true });
    setTimeout(lift, 2500);
  } else lift();
})();

/* ---------- reset of the app: first tap asks, second tap within 3 s clears everything saved ---------- */
{
  const btn = $("reset-app");
  let armed = 0;
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (performance.now() - armed < 3000) {
      localStorage.clear(); // symptoms, places, game choice, settings: back to the first launch
      location.href = "./index.html";
      return;
    }
    armed = performance.now();
    btn.textContent = "Reset? Tap again";
    btn.classList.add("confirm");
    setTimeout(() => {
      btn.textContent = "Reset";
      btn.classList.remove("confirm");
    }, 3000);
  });
}

// leaving the page (Back, another page): its sound stops at once
window.addEventListener("pagehide", () => {
  bgVideo.pause();
  music.pause();
  cliffSnd.pause();
  BreathVoice.stop();
});

/* quick controls (top right): they drive the settings panel's own inputs, so both stay in step */
{
  const panel = (id) => Settings.el?.querySelector("#" + id),
    $ = (id) => document.getElementById(id);
  const vibe = $("q-vibe");
  const syncVibe = () => vibe.classList.toggle("on", !!panel("opt-vibe")?.checked);
  vibe.addEventListener("click", () => {
    const box = panel("opt-vibe");
    if (!box) return;
    box.checked = !box.checked;
    box.dispatchEvent(new Event("change"));
    syncVibe();
  });
  syncVibe();
  for (const [q, id] of [
    ["q-music", "music-vol"],
    ["q-guide", "guide-vol"],
  ]) {
    const wrap = $(q),
      slider = wrap.querySelector("input");
    slider.value = panel(id)?.value ?? 0.6;
    const zero = () => wrap.classList.toggle("zero", +slider.value === 0); // icon struck through at 0
    zero();
    wrap.querySelector("button").addEventListener("click", () => {
      const open = !wrap.classList.contains("open");
      document.querySelectorAll("#quick .q.open").forEach((o) => o.classList.remove("open"));
      wrap.classList.toggle("open", open);
      slider.value = panel(id)?.value ?? slider.value;
    });
    slider.addEventListener("input", () => {
      const inp = panel(id);
      if (!inp) return;
      inp.value = slider.value;
      zero();
      inp.dispatchEvent(new Event("input"));
      if (+slider.value > 0 && Settings.muted) Settings.setMuted(false);
    });
  }
}
