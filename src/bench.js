/* Bench refuge (MVP): walk to a bench, sit down, breathe.
 * - Touch: hold ◀ / ▶ to walk, "Sit down" appears near the bench. Keyboard: ← → and ↓ / Space.
 * - Seated: a 4 s in / 6 s out guide (6 breaths/min). Each completed breath lights the place a little
 *   more and lets the music rise; this progress never goes back down (positive feedback only).
 * - A place = parallax layers + music + where the bench and the ground are (PLACES below).
 * The images and the music are the person's local files in public/bench/ (git-ignored, see README).
 * If a file is missing, the scene still runs: a generated cave, a plain original placeholder figure. */

import { Companion, glyphSupported, torchSupported } from "./companion.js";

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
const VERSION = "v22"; // shown on screen, to check that the browser runs the latest file
document.getElementById("version").textContent = VERSION;

const PLACES = [
  {
    // the local Hot Spring video as background, a few foreground pieces on top
    id: "hot-spring",
    name: "Hot Spring",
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
    id: "cave",
    name: "Cave",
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
// settings saved like the refuges' (localStorage keys start with "breather.")
const store = {
  get(k, d) {
    try {
      const v = localStorage.getItem("breather." + k);
      return v === null ? d : JSON.parse(v);
    } catch {
      return d;
    }
  },
  set(k, v) {
    localStorage.setItem("breather." + k, JSON.stringify(v));
  },
};
let CYCLES_TO_FULL = store.get("bench.cycles", 8); // breaths until the place is fully lit (settings)
let DARK = store.get("bench.dark", 0.35); // darkness of the place before the first breath (settings)
const HERO_H = 0.17; // character height × screen height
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
const img = { idle: [], walk: [], sit: [], jump: [], bench: null, layers: [], props: [] };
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
  cycles = 0,
  glow = 0, // 0 → 1, only rises
  started = false;
const music = new Audio();
music.loop = true;
music.volume = 0;

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  worldW = place.width;
}
window.addEventListener("resize", resize);

async function setPlace(p) {
  place = p;
  if (p.video) {
    bgVideo.src = p.video.src;
    bgVideo.addEventListener("loadedmetadata", () => (bgVideo.currentTime = p.video.start || 0), { once: true });
    bgVideo.play().catch(() => {}); // muted until the first touch
  } else bgVideo.removeAttribute("src");
  img.layers = (
    await Promise.all((p.layers || []).map(async (l) => ({ ...l, img: await loadImg(l.src) })))
  ).filter((l) => l.img);
  img.props = (
    await Promise.all((p.props || []).map(async (l) => ({ ...l, img: await loadImg(l.src) })))
  ).filter((l) => l.img);
  resize();
  hero.x = Math.min(0.3, worldW * 0.15);
  if (p.music !== music.dataset.src) {
    music.dataset.src = p.music || "";
    if (p.music) music.src = p.music;
    else music.removeAttribute("src");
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
  if (e.key === "ArrowLeft") input = -1;
  else if (e.key === "ArrowRight") input = 1;
  else if (e.key === "ArrowDown" || e.key === " ") toggleSit();
});
window.addEventListener("keyup", (e) => {
  if ((e.key === "ArrowLeft" && input < 0) || (e.key === "ArrowRight" && input > 0)) input = 0;
});
$("sit").addEventListener("click", toggleSit);

const benchX = () => place.benchX * worldW;
// rest spots: the bench, and the middle of the spring when the place has one
const restSpots = () => {
  const spots = [{ id: "bench", x: benchX() }];
  if (place.water) spots.push({ id: "water", x: ((place.water.from + place.water.to) / 2) * worldW });
  return spots;
};
const nearSpot = () => restSpots().find((r) => Math.abs(hero.x - r.x) < SIT_RANGE);
const nearBench = () => !!nearSpot();
let restAt = null; // "bench" | "water" while resting

function toggleSit() {
  if (!sitting && !nearBench()) return;
  sitting = !sitting;
  document.body.classList.toggle("sitting", sitting);
  $("sit").textContent = sitting ? "Get up" : "Rest";
  if (sitting) {
    const spot = nearSpot();
    restAt = spot.id;
    hero.x = spot.x;
    sitStart = performance.now();
    cycles = 0;
  } else {
    $("cue").style.opacity = 0;
    Companion.stop($("dim"));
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

/* ---------- settings (⚙ or the D key) ---------- */
const toggleSettings = () => $("settings").classList.toggle("show");
$("gear").addEventListener("click", toggleSettings);
window.addEventListener("keydown", (e) => {
  if (e.key === "d" && e.target.tagName !== "INPUT") toggleSettings();
});
// companions of the guide: same options and saved choices as the refuges' screen
for (const [id, key] of [
  ["opt-bright", "brightness"],
  ["opt-vibe", "vibration"],
  ["opt-torch", "torch"],
]) {
  Companion[key] = store.get(key, false);
  $(id).checked = Companion[key];
  $(id).addEventListener("change", () => {
    Companion[key] = $(id).checked;
    store.set(key, Companion[key]);
    if (key !== "vibration" && !Companion[key]) Companion.stop($("dim"));
  });
}
torchSupported().then((ok) => ($("opt-torch-row").hidden = !ok));
$("opt-glyph").hidden = !glyphSupported;
Companion.glyph = store.get("glyphMode", "none");
const glyphInput = document.querySelector(`input[name=glyph][value=${Companion.glyph}]`);
if (glyphInput) glyphInput.checked = true;
document.querySelectorAll("input[name=glyph]").forEach((r) =>
  r.addEventListener("change", () => {
    Companion.glyph = r.value;
    store.set("glyphMode", r.value);
    if (r.value === "none") Companion.stop($("dim"));
  }),
);
// light of the place
for (const [id, key, get, set, fmt] of [
  ["dark", "bench.dark", () => DARK, (v) => (DARK = v), (v) => Math.round(v * 100) + " %"],
  ["cycles", "bench.cycles", () => CYCLES_TO_FULL, (v) => (CYCLES_TO_FULL = v), (v) => String(v)],
]) {
  const input = $(id),
    show = () => ($(id + "-v").textContent = fmt(get()));
  input.value = get();
  show();
  input.addEventListener("input", () => {
    set(+input.value);
    store.set(key, +input.value);
    show();
  });
}

/* ---------- breathing ---------- */
// returns lungs 0 (empty) → 1 (full) and the phase, for the current time while seated
function breath(now) {
  const t = (now - sitStart) / 1000 - 1.5; // a short rest before the first inhale
  if (t < 0) return { lungs: 0, phase: null };
  const c = IN_S + OUT_S,
    k = Math.floor(t / c),
    u = t - k * c;
  if (k > cycles) cycles = k;
  const r = IN_S / c; // share of the circle for the inhale (shorter arc)
  // u: progress in the phase (0 → 1), for the guide's companions
  if (u < IN_S) {
    const e = (1 - Math.cos((u / IN_S) * Math.PI)) / 2;
    return { lungs: e, phase: "in", s: r * e, u: u / IN_S };
  }
  const e = (1 - Math.cos(((u - IN_S) / OUT_S) * Math.PI)) / 2;
  return { lungs: 1 - e, phase: "out", s: r + (1 - r) * e, u: (u - IN_S) / OUT_S };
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
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
function drawGuide(b, show) {
  const g = $("guide");
  g.style.opacity = show && b.phase ? 1 - glow * 0.6 : 0; // steps back as the place lights up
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

  // a "world" video sets the world width once its size is known
  const vw0 = place.video?.world && bgVideo.videoWidth;
  if (vw0) {
    worldW = (bgVideo.videoWidth / bgVideo.videoHeight) * place.video.zoom;
    hero.x = Math.max(0.15, Math.min(worldW - 0.15, hero.x));
  }
  // move
  if (!sitting && started && input) {
    // with a world video, stop half a screen from its edges so it always fills the screen
    const edge = vw0 ? 0.15 : 0.1;
    hero.x = Math.max(edge, Math.min(worldW - edge, hero.x + input * SPEED * dt));
    hero.dir = input;
  }
  // resting in the water: standing still in it (idle); on the bench: seated
  hero.state = sitting ? "sit" : input && started ? "walk" : "idle"; // seated on the bench or in the water
  $("sit").hidden = !sitting && !nearBench();

  // breathe
  const b = sitting ? breath(now) : { lungs: 0, phase: null, s: 0 };
  drawGuide(b, sitting);
  if (sitting) {
    glow = Math.max(glow, Math.min(1, cycles / CYCLES_TO_FULL));
    const cue = $("cue");
    if (b.phase) cue.dataset.phase = b.phase; // "in" / "out" cross-fade (bench.css)
    cue.style.opacity = b.phase ? 1 - glow * 0.6 : 0; // the guide steps back as the place lights up
    // brightness, vibration, flashlight, Glyph: part of the guide, they step back with it
    if (b.phase) Companion.update(b, 1 - glow * 0.6, $("dim"));
  }
  // music (or the video's own sound) rises with calm and never goes back down
  const snd = place.music ? music : place.video?.sound ? bgVideo : null;
  if (started && snd) snd.volume += (0.25 + 0.55 * glow - snd.volume) * Math.min(1, dt);

  // camera centred on the hero
  const unit = H,
    viewW = W / unit,
    // the character stays in the middle of the screen; a world video stops scrolling at its edges
    cam = place.video?.world
      ? Math.max(0, Math.min(worldW - viewW, hero.x - viewW / 2))
      : hero.x - viewW / 2;
  const gy = place.ground * H,
    sx = (wx) => (wx - cam) * unit;

  drawBackground(cam, unit, now, b.lungs);

  // bench
  if (img.bench) {
    const bh = HERO_H * H * 0.6,
      bw = (bh * img.bench.width) / img.bench.height;
    ctx.drawImage(img.bench, sx(benchX()) - bw / 2, gy - bh, bw, bh);
  } else {
    ctx.fillStyle = "#3a3f4f";
    ctx.fillRect(sx(benchX()) - 50, gy - 30, 100, 8);
  }

  // breathing light: a soft halo around the rest spot that swells with the guide
  if (sitting) {
    const rx = restAt === "water" ? hero.x : benchX();
    const r = H * (0.18 + 0.1 * b.lungs + 0.25 * glow);
    const halo = ctx.createRadialGradient(sx(rx), gy - H * 0.08, 0, sx(rx), gy - H * 0.08, r);
    halo.addColorStop(0, `rgba(255,236,200,${0.1 + 0.15 * b.lungs + 0.15 * glow})`);
    halo.addColorStop(1, "rgba(255,236,200,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, W, H);
  }

  // hero (seated: raised onto the bench seat)
  const hh = HERO_H * H;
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
    // above the surface: as usual; under it: veiled (drawn again with low alpha, clipped)
    const draw = () =>
      hero.state === "sit"
        ? drawSprite(img.sit.length ? img.sit : img.idle, 5, sx(hero.x), gy + sink, hh, hero.dir, now)
        : hero.state === "walk"
        ? drawSprite(img.walk, 12, sx(hero.x), gy + sink, hh, hero.dir, now)
        : drawSprite(img.idle, 6, sx(hero.x), gy + sink, hh, hero.dir, now);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, gy);
    ctx.clip();
    draw();
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, gy, W, H);
    ctx.clip();
    ctx.globalAlpha = 0.25;
    draw();
    ctx.restore();
    // a soft light ring on the surface around the legs
    const ring = ctx.createRadialGradient(sx(hero.x), gy, 0, sx(hero.x), gy, hh * 0.5);
    ring.addColorStop(0, "rgba(235,240,255,0.35)");
    ring.addColorStop(1, "rgba(235,240,255,0)");
    ctx.fillStyle = ring;
    ctx.fillRect(sx(hero.x) - hh * 0.5, gy - hh * 0.08, hh, hh * 0.16);
  } else if (hero.state === "sit")
    drawSprite(img.sit.length ? img.sit : img.idle, 5, sx(hero.x), gy - hh * 0.12, hh, hero.dir, now);
  else if (hero.state === "walk") drawSprite(img.walk, 12, sx(hero.x), gy, hh, hero.dir, now);
  else drawSprite(img.idle, 6, sx(hero.x), gy, hh, hero.dir, now);

  drawProps(cam, unit, true, b.lungs);

  // the place's light breathes all the time (4 s in / 6 s out), a little behind (smoothed ~1.2 s);
  // while resting it follows the guide itself
  const clock = sitting ? b.lungs : ambientLungs(now);
  amb += (clock - amb) * Math.min(1, dt / 1.2);
  // darkness (35 % by default) lifts as calm is gained, a little more on each inhale; none once fully lit
  ctx.fillStyle = `rgba(0,0,0,${Math.max(0, (DARK - 0.12 * amb) * (1 - glow))})`;
  ctx.fillRect(0, 0, W, H);

  requestAnimationFrame(frame);
}

(async () => {
  [img.idle, img.walk, img.sit, img.bench, img.jump] = await Promise.all([
    loadAll(SPRITES.idle),
    loadAll(SPRITES.walk),
    loadAll(SPRITES.sit),
    loadImg(SPRITES.bench),
    loadAll(SPRITES.jump),
  ]);
  // the place chosen on the game choice (index.html#game), Hot Spring otherwise
  const wanted = new URLSearchParams(location.search).get("place");
  await setPlace(PLACES.find((p) => p.id === wanted) || PLACES[0]);
  requestAnimationFrame(frame);
})();
