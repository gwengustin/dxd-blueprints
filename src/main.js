import { BreathVoice } from "./ambience.js";
import { Bio, smooth } from "./biodata.js";
import { Companion } from "./companion.js";
import { Settings, mountSettings, particleListeners } from "./settings.js";
import { store } from "./store.js";
import { Particles, WORLD_PARTICLES } from "./particles.js";
import { SCENES, loadScene, drawScene, sceneCam } from "./parallax.js";
import "./style.css";

/* Virtual refuge – visual prototype
 * - Three tracks: v1 (refuge choice on tiles: game videos or a YouTube link), Create your refuge (the person's
 *   own videos in circles, framed by touch, then a calibration), In game (the game page, src/game.js)
 * - Breathing screen: a ball on a thin circle, inhale (rises, slows down at the top)
 *   then exhale (comes back down slowly); the pace starts from the person's own
 *   and slows down little by little towards the target
 * - The more the crisis settles (src/biodata.js), the more the refuge appears, the music rises
 *   and the breathing guide fades out.
 * Shared with the game page: biodata.js (SimData / simulation → calm), settings.js (⚙ panel), store.js.
 */
const $ = (id) => document.getElementById(id);

/* ---------- Refuges ---------- */
// video: YouTube id; start / end: looped excerpt (s); focus: point of the video placed at the centre
// of the circle (x = 0: aligned left, 1: aligned right); thumb: video frame shown on the tile; sound: guide sound (ambience.js)
const WORLDS = [
  {
    id: "hks",
    name: "Hollow Knight: Hot Spring in Deepnest",
    video: "Brhhv4O7H7E", // 1:44, looped whole; the knight on the bench, right of centre
    focus: { x: 0.575, y: 0.6 },
    zoom: 1,
    thumb: "maxres1",
    sound: "spring",
  },
  {
    id: "hk",
    name: "Hollow Knight",
    video: "4BcsB4OTXP0",
    start: 0,
    end: 840, // the knight resting on the bench
    focus: { x: 0.705, y: 0.55 },
    zoom: 1,
    thumb: "maxres1",
    sound: "cave",
  },
  {
    id: "lis",
    name: "Life is Strange",
    video: "v3RXOl16eYM", // sitting on the bench
    focus: { x: 0.75, y: 0.5 },
    zoom: 1,
    thumb: "maxres1",
    sound: "dusk",
  },
  {
    id: "mc",
    name: "Minecraft",
    video: "_uPpHMM1RSE",
    start: 9,
    focus: { x: 0.5, y: 0.5 },
    zoom: 1,
    thumb: "maxres1",
    sound: "meadow",
  },
  {
    id: "ow",
    name: "Outer Wilds",
    video: "R-6XroUmtSE",
    focus: { x: 0.5, y: 0.5 },
    zoom: 1,
    thumb: "maxres2",
    sound: "campfire",
  },
  {
    id: "tld",
    name: "The Long Dark",
    video: "PnUW6MYG8vs",
    start: 1,
    focus: { x: 0.5, y: 0.5 },
    zoom: 1,
    thumb: "maxres1",
    sound: "snow",
  },
  {
    id: "fw",
    name: "Firewatch",
    video: "du-C9cIhZcA",
    end: 608,
    focus: { x: 0.5, y: 0.5 },
    zoom: 1,
    thumb: "maxres1",
    sound: "forest",
  },
  {
    id: "sn",
    name: "Subnautica",
    video: "X-013Dz_JVM", // 2 h of reef ambience: the first 10 minutes
    end: 600,
    focus: { x: 0.5, y: 0.5 },
    zoom: 1,
    thumb: "maxres2",
    sound: "reef",
  },
  {
    id: "sk",
    name: "Skyrim",
    video: "MF-WuQBhLOc", // Whiterun at night under the aurora
    start: 2105, // 35:05
    end: 2370, // 39:30
    focus: { x: 0.5, y: 0.5 },
    zoom: 1,
    thumb: "maxres3",
    sound: "aurora",
  },
  // the person's own video: link, excerpt and framing set on the choice screen; default sound (wind)
  {
    id: "yt",
    name: "YouTube link",
    hint: "Paste a link, then frame what sits at the centre of the circle",
    custom: true,
    focus: { x: 0.5, y: 0.5 },
    zoom: 1.1,
    sound: "wind",
  },
  // "Create your refuge": the video of the big circle (stored like the YouTube link: yt.mine, seg.mine,
  // frame.mine); not one of the v1 tiles
  {
    id: "mine",
    name: "Your refuge",
    custom: true,
    hidden: true,
    focus: { x: 0.5, y: 0.5 },
    zoom: 1.1,
    sound: "wind",
  },
];
const CUSTOM = WORLDS.find((w) => w.id === "yt");
if (!WORLDS.some((w) => w.id === store.get("world") && !w.hidden))
  store.set("world", WORLDS[0].id);
// v2: Hollow Knight fully zoomed out → forget a previously saved framing
if (store.get("v", 1) < 2) {
  localStorage.removeItem("breather.frame.hk");
  store.set("v", 2);
}
let worldId = store.get("world");

// "1:30", "90" or "1:02:03" → seconds
function parseTime(str) {
  if (!str || !str.trim()) return null;
  const parts = str.trim().split(":").map(Number);
  if (parts.some(isNaN)) return null;
  return parts.reduce((a, x) => a * 60 + x, 0);
}
const fmtTime = (s) =>
  Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");

/* Position of the 16:9 video in a W×H frame so that the focus point lands on (cx, cy).
 * The video always covers the frame, keeping its shape (portrait, square or landscape), zoomed by f.z. */
function frameRect(W, H, cx, cy, f) {
  const vh = Math.max(H, (W * 9) / 16) * f.z,
    vw = (vh * 16) / 9;
  return {
    width: vw,
    height: vh,
    left: Math.min(0, Math.max(W - vw, cx - f.x * vw)),
    top: Math.min(0, Math.max(H - vh, cy - f.y * vh)),
  };
}
const px = (r) => ({
  width: r.width + "px",
  height: r.height + "px",
  left: r.left + "px",
  top: r.top + "px",
});

/* Framing preview (custom YouTube video) */
let preview = null,
  previewTimer = null;
function layoutPreview() {
  const box = document.querySelector(".preview");
  if (!box) return;
  const ph = $("phone");
  box.style.aspectRatio = ph.clientWidth + " / " + ph.clientHeight; // same shape as the screen
  const ifr = box.querySelector("iframe");
  if (!ifr) return;
  const W = box.clientWidth,
    H = box.clientHeight;
  Object.assign(ifr.style, px(frameRect(W, H, W / 2, H / 2, framing(CUSTOM))));
}
async function loadPreview(url) {
  const info = parseYouTube(url);
  const sg = store.get("seg." + CUSTOM.id, {});
  if (info && sg.start != null) info.start = sg.start;
  const box = document.querySelector(".preview");
  if (!box) return;
  if (preview) {
    try {
      preview.destroy();
    } catch {}
    preview = null;
  }
  box.querySelector(".pv").innerHTML = '<div id="yt-preview"></div>';
  resetCover(box.querySelector(".yt-cover"));
  box.classList.toggle("empty", !info);
  if (!info) return;
  await loadYtApi();
  preview = new YT.Player("yt-preview", {
    videoId: info.id,
    playerVars: {
      autoplay: 1,
      mute: 1,
      controls: 0,
      disablekb: 1,
      modestbranding: 1,
      rel: 0,
      playsinline: 1,
      loop: 1,
      playlist: info.id,
      start: info.start,
      iv_load_policy: 3,
      fs: 0,
    },
    events: {
      onReady: (e) => {
        e.target.mute();
        e.target.playVideo();
        layoutPreview();
      },
      onStateChange: (e) => updateCover(box.querySelector(".yt-cover"), e.data),
    },
  });
}

// refuge tiles (preview framed as in the exercise), then the custom video at the very bottom
function renderWorlds() {
  const box = $("worlds");
  box.innerHTML = "";
  if (preview) {
    try {
      preview.destroy();
    } catch {}
    preview = null;
  }
  for (const w of WORLDS) {
    if (w.hidden) continue;
    const el = document.createElement("div");
    el.className =
      "world " +
      (w.custom ? "custom" : "tile") +
      (w.id === worldId ? " selected" : "");
    el.dataset.id = w.id;
    if (w.custom) {
      el.innerHTML = `<div class="name">${w.name}</div><div class="hint">${w.hint}</div>`;
      el.appendChild(customEditor(w));
    } else {
      el.innerHTML = `<img alt="" src="https://i.ytimg.com/vi/${w.video}/${w.thumb}.jpg"><span class="name">${w.name}</span>`;
    }
    el.addEventListener("click", () => selectWorld(w.id));
    box.appendChild(el);
  }
  requestAnimationFrame(() => {
    layoutTiles();
    layoutPreview();
  });
  if (worldId === CUSTOM.id)
    setTimeout(() => loadPreview(store.get("yt." + CUSTOM.id, "")), 0);
}
// the tiles' size can change without a window resize (landscape: the YouTube link's editor opens beside them)
new ResizeObserver(() => layoutTiles()).observe($("worlds"));
function layoutTiles() {
  document.querySelectorAll("#worlds .tile").forEach((el) => {
    const W = el.clientWidth,
      H = el.clientHeight,
      w = WORLDS.find((x) => x.id === el.dataset.id);
    Object.assign(
      el.querySelector("img").style,
      px(frameRect(W, H, W / 2, H / 2, framing(w))),
    );
  });
}
function selectWorld(id) {
  if (worldId === id) return;
  worldId = id;
  store.set("world", id);
  document
    .querySelectorAll("#worlds .world")
    .forEach((el) => el.classList.toggle("selected", el.dataset.id === id));
  if (id === CUSTOM.id) {
    loadPreview(store.get("yt." + id, ""));
    requestAnimationFrame(() => {
      layoutPreview();
      document
        .querySelector(".world.custom")
        .scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  } else if (preview) {
    try {
      preview.destroy();
    } catch {}
    preview = null;
  }
  preloadWorld();
}
// link, excerpt and framing of the custom video (visible when it is selected)
function customEditor(w) {
  const ed = document.createElement("div");
  ed.className = "editor";
  const f = framing(w);
  ed.innerHTML = `
    <input class="url" placeholder="https://www.youtube.com/watch?v=…">
    <div class="seg">
      <label>Start <input class="t" data-k="start" placeholder="0:00"></label>
      <label>End <input class="t" data-k="end" placeholder="end"></label>
      <span class="hint">looped</span>
    </div>
    <div class="frame-edit">
      <div class="preview empty"><div class="pv"></div><div class="yt-cover"></div>
        <svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40"/></svg>
        <span class="pv-empty">preview</span></div>
      <div class="sliders">
        <label>Horizontal<input type="range" data-k="x" min="0" max="1" step="0.005" value="${f.x}"></label>
        <label>Vertical<input type="range" data-k="y" min="0" max="1" step="0.005" value="${f.y}"></label>
        <label>Zoom<input type="range" data-k="z" min="1" max="3" step="0.05" value="${f.z}"></label>
        <span class="hint">Put what should be at the centre of the circle.</span>
      </div>
    </div>`;
  ed.addEventListener("click", (e) => e.stopPropagation());
  const inp = ed.querySelector(".url");
  inp.value = store.get("yt." + w.id, "");
  inp.addEventListener("input", () => {
    store.set("yt." + w.id, inp.value.trim());
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => {
      loadPreview(inp.value.trim());
      preloadWorld();
    }, 600);
  });
  const seg = store.get("seg." + w.id, {});
  ed.querySelectorAll("input.t").forEach((t) => {
    t.value = seg[t.dataset.k] != null ? fmtTime(seg[t.dataset.k]) : "";
    t.addEventListener("change", () => {
      const cur = store.get("seg." + w.id, {});
      const v = parseTime(t.value);
      if (v == null) delete cur[t.dataset.k];
      else cur[t.dataset.k] = v;
      t.value = v == null ? "" : fmtTime(v);
      store.set("seg." + w.id, cur);
      clearTimeout(previewTimer);
      previewTimer = setTimeout(() => {
        loadPreview(inp.value.trim());
        preloadWorld();
      }, 300);
    });
  });
  ed.querySelectorAll("input[type=range]").forEach((r) =>
    r.addEventListener("input", () => {
      const cur = framing(w);
      cur[r.dataset.k] = +r.value;
      store.set("frame." + w.id, { x: cur.x, y: cur.y, z: cur.z });
      layoutPreview();
    }),
  );
  return ed;
}

/* Screens: each one may clean up when it is left (players of its previews) and has its back arrow's target */
const onLeave = {},
  backTo = {};
let current = "screen-home";
let show = function (screen) {
  if (screen !== current) onLeave[current]?.();
  // nothing of the game choice keeps playing on another screen
  if (screen !== "screen-games")
    document.querySelectorAll(".game-slide video").forEach((v) => (v.pause(), (v.muted = true)));
  current = screen;
  $("phone").dataset.screen = screen; // style.css: the ⚙ is easier to see over the calibration's video
  document
    .querySelectorAll(".screen")
    .forEach((s) => s.classList.remove("active"));
  $(screen).classList.add("active");
  $("back-btn").hidden = !backTo[screen];
  // settings (⚙ / D): only while breathing or calibrating
  let create = false;
  try {
    create = mode === "create"; // (mode is declared further down)
  } catch {}
  // settings: while breathing or calibrating, and on the screens of "Create your refuge" (prototype 2)
  const gear =
    screen === "screen-breathe" ||
    screen === "screen-calibrate" ||
    (create && ["screen-refuge", "screen-define", "screen-settings"].includes(screen)) ||
    screen === "screen-games"; // v3 in game
  $("gear").hidden = !gear;
  $("quick").hidden = !gear;
  document.querySelectorAll("#quick .q.open").forEach((q) => q.classList.remove("open"));
  if (!gear) Settings.el?.classList.remove("show");
  if (screen === "screen-choose") checkSimData(); // the refuge choice shows whether SimData runs
  // Reset: on the refuge home of "Create your refuge" (2) and on the game choice (3)
  try {
    $("reset-proto").hidden = !(screen === "screen-games" || (screen === "screen-refuge" && mode === "create"));
  } catch {} // (mode is declared further down)
};
$("back-btn").addEventListener("click", () => backTo[current]?.());

/* ---------- YouTube ---------- */
function parseYouTube(s) {
  if (!s) return null;
  if (/^[\w-]{11}$/.test(s)) return { id: s, start: 0 };
  try {
    const u = new URL(s);
    let id = u.searchParams.get("v");
    if (!id && u.hostname.includes("youtu.be")) id = u.pathname.slice(1);
    if (!id) {
      const m = u.pathname.match(/\/(embed|shorts|live)\/([\w-]{11})/);
      if (m) id = m[2];
    }
    const t = u.searchParams.get("t") || u.searchParams.get("start") || "0";
    return id ? { id, start: parseInt(t, 10) || 0 } : null;
  } catch {
    return null;
  }
}
let ytPlayer = null,
  ytReady = false,
  ytApiLoaded = null,
  ytSeg = null;
// buffering the video while the refuge is chosen: played muted, paused as soon as it plays
let ytWarming = false;
function loadYtApi() {
  if (ytApiLoaded) return ytApiLoaded;
  ytApiLoaded = new Promise((res) => {
    window.onYouTubeIframeAPIReady = res;
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(s);
  });
  return ytApiLoaded;
}
/* Local copy of a game refuge's video (public/videos/<refuge id>.mp4, already cut to its excerpt, see README):
 * a <video> element with the few YouTube player methods used here and the same state codes.
 * If the file is missing, the refuge falls back to YouTube. */
const PS = { ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3 }; // same codes as YT.PlayerState
class LocalPlayer {
  constructor(id, src, events) {
    const v = document.createElement("video");
    Object.assign(v, { src, loop: true, muted: true, preload: "auto" });
    v.setAttribute("playsinline", "");
    document.getElementById(id).replaceWith(v);
    this.v = v;
    const state = (data) => () => events.onStateChange({ data });
    v.addEventListener("playing", state(PS.PLAYING));
    v.addEventListener("pause", state(PS.PAUSED));
    v.addEventListener("waiting", state(PS.BUFFERING));
    v.addEventListener("ended", state(PS.ENDED));
    v.addEventListener("canplay", () => events.onReady(), { once: true });
    v.addEventListener("error", () => events.onError(), { once: true });
  }
  playVideo() {
    this.v.play().catch(() => {});
  }
  pauseVideo() {
    this.v.pause();
  }
  seekTo(t) {
    this.v.currentTime = t;
  }
  getCurrentTime() {
    return this.v.currentTime;
  }
  setVolume(x) {
    this.v.volume = Math.max(0, Math.min(1, x / 100));
  }
  getVolume() {
    return Math.round(this.v.volume * 100);
  }
  mute() {
    this.v.muted = true;
  }
  unMute() {
    this.v.muted = false;
  }
  destroy() {
    this.v.pause();
    this.v.removeAttribute("src");
    this.v.load();
    this.v.remove();
  }
}
const localVideo = (w) => (w.custom ? null : `videos/${w.id}.mp4`);

/* YouTube draws its own play / pause icons over the video (paused, end screen, play bezel):
 * a black cover hides the player until it has really been playing for a moment.
 * Buffering keeps the cover as it is, so the seek at the end of a looped excerpt doesn't flash. */
const COVER_DELAY = 1000; // ms of playback before uncovering (the play bezel lasts ~0.5 s)
// the circles show the middle of the video, where YouTube's pause button stays ~3 s after the start
const CIRCLE_COVER_DELAY = 3500;
function updateCover(cover, state, delay = COVER_DELAY) {
  if (!cover) return;
  clearTimeout(cover.timer);
  if (state === PS.PLAYING)
    cover.timer = setTimeout(() => cover.classList.add("off"), delay);
  else if (state !== PS.BUFFERING) cover.classList.remove("off");
}
function resetCover(cover) {
  if (!cover) return;
  clearTimeout(cover.timer);
  cover.classList.remove("off");
}
// local: URL of the local copy (tried first), or null for YouTube
async function prepareVideo(info, key, local) {
  if (!local) await loadYtApi();
  if (key !== ytKey) return; // another refuge was chosen meanwhile
  resetCover($("yt-cover"));
  if (ytPlayer) {
    ytPlayer.destroy();
    ytPlayer = null;
    ytReady = false;
    $("yt-wrap").innerHTML = '<div id="yt"></div>';
  }
  ytSeg = local ? { start: 0 } : info; // the local copy is already cut to the excerpt
  ytWarming = false;
  const events = {
    onReady: () => {
      ytReady = true;
      ytPlayer.setVolume(0);
      layoutWorld();
      if (running) playWorldVideo(false);
      else {
        ytWarming = true;
        ytPlayer.mute();
        ytPlayer.playVideo();
      } // muted autoplay is allowed without a click
    },
    onError: () => {
      // no local copy: YouTube instead
      if (local && !ytReady) return prepareVideo(info, key, null);
      // unplayable video (removed, embedding refused…): nothing to wait for
      ytWarming = false;
      setStartReady(key);
    },
    onStateChange: (e) => {
      updateCover($("yt-cover"), e.data);
      // warm-up: the first seconds are now buffered, wait at the start of the excerpt
      if (ytWarming && e.data === PS.PLAYING) {
        ytWarming = false;
        ytPlayer.pauseVideo();
        ytPlayer.seekTo(ytSeg.start || 0, true);
        setStartReady(key);
        return;
      }
      if (e.data === PS.ENDED) {
        ytPlayer.seekTo(ytSeg.start || 0, true);
        ytPlayer.playVideo();
      }
      if (e.data === PS.PAUSED && running) ytPlayer.playVideo();
    },
  };
  if (local) {
    ytPlayer = new LocalPlayer("yt", local, events);
    return;
  }
  ytPlayer = new YT.Player("yt", {
    videoId: info.id,
    playerVars: {
      autoplay: 0,
      controls: 0,
      disablekb: 1,
      modestbranding: 1,
      rel: 0,
      playsinline: 1,
      loop: info.end ? 0 : 1,
      playlist: info.id,
      start: info.start,
      iv_load_policy: 3,
      fs: 0,
    },
    events,
  });
}

/* Crops the 16:9 video so that the focus point (the character) lands at the centre of the circle */
function circleCenter() {
  const ph = $("phone").getBoundingClientRect(),
    g = $("guide").getBoundingClientRect();
  const k = g.width / 300; // viewBox 300 x 300
  return { x: g.left - ph.left + ARC.cx * k, y: g.top - ph.top + ARC.cy * k };
}
function framing(w) {
  const d = {
    x: (w.focus || {}).x ?? 0.5,
    y: (w.focus || {}).y ?? 0.5,
    z: w.zoom || 1.1,
  };
  // game refuges: framing fixed in WORLDS; only the custom video keeps the one set on the choice screen
  return w.custom ? Object.assign(d, store.get("frame." + w.id, {})) : d;
}
let reveal = { x: 0, y: 0, d: 1 }; // centre of the circle and distance to the farthest corner (px)
/* Look around: dragging the breathing screen sideways moves the refuge a little to the left or right
 * (a share of the screen width at most, never past the video's edges). Kept until the next session. */
const PAN_MAX = 0.35; // × screen width, each way
let pan = 0; // px, + = the video moves right (shows more of its left side)
function layoutWorld() {
  const w = currentWorld(),
    ph = $("phone").getBoundingClientRect(),
    c = circleCenter();
  const W = ph.width,
    H = ph.height;
  const f = framing(w);
  const r = frameRect(W, H, c.x, c.y, f);
  pan = Math.min(
    Math.min(-r.left, PAN_MAX * W),
    Math.max(Math.max(W - r.width - r.left, -PAN_MAX * W), pan),
  );
  r.left += pan;
  const ifr = document.querySelector("#yt-wrap iframe, #yt-wrap video");
  if (ifr) Object.assign(ifr.style, px(r));
  reveal = {
    x: c.x,
    y: c.y,
    d: Math.hypot(Math.max(c.x, W - c.x), Math.max(c.y, H - c.y)),
  };
}
/* The refuge appears from the centre outwards: a soft dark vignette, centred on the circle,
 * opens up as edges goes from 0 (a wide glow in the middle) to 1 (whole screen, nothing left).
 * Eased stops make a long, gradual falloff instead of a hard ring. */
function drawVignette(edges) {
  const { x, y, d } = reveal;
  const outer = d * (0.45 + 0.85 * edges),
    inner = outer * (0.1 + 0.7 * edges);
  const dark = 0.95 - 0.35 * edges,
    at = (k) => (inner + (outer - inner) * k).toFixed(1) + "px";
  $("vignette").style.background =
    `radial-gradient(circle at ${x.toFixed(1)}px ${y.toFixed(1)}px, ` +
    `rgba(0, 0, 0, 0) ${at(0)}, rgba(0, 0, 0, ${(dark * 0.12).toFixed(3)}) ${at(0.25)}, ` +
    `rgba(0, 0, 0, ${(dark * 0.4).toFixed(3)}) ${at(0.5)}, rgba(0, 0, 0, ${(dark * 0.75).toFixed(3)}) ${at(0.75)}, ` +
    `rgba(0, 0, 0, ${dark.toFixed(3)}) ${at(1)})`;
}
{
  let from = null; // drag start: pointer x and pan
  const screen = $("screen-breathe");
  screen.addEventListener("pointerdown", (e) => {
    if (e.target.closest("button, #debug")) return; // buttons and settings keep their own gestures
    from = { x: e.clientX, pan, id: e.pointerId };
    screen.setPointerCapture(e.pointerId); // keeps following the finger past the screen's edge
  });
  screen.addEventListener("pointermove", (e) => {
    if (!from || e.pointerId !== from.id) return;
    pan = from.pan + e.clientX - from.x;
    layoutWorld();
  });
  const end = (e) => {
    if (from && e.pointerId === from.id) from = null;
  };
  screen.addEventListener("pointerup", end);
  screen.addEventListener("pointercancel", end);
}
window.addEventListener("resize", () => {
  layoutWorld();
  previews.forEach((p) => p.layout());
  if (!running) {
    layoutTiles();
    layoutPreview();
  }
});

/* ---------- Respiration ---------- */
// fixed in code (no longer in the settings): 4 s in / 6 s out = 6 breaths/min
const inspS = 4,
  expS = 6;
const SOUND_OFFSET = 0; // s added to the automatic latency compensation (+ = sound earlier)
const ARC = { cx: 150, cy: 150, r: 115 };
const GAP = 0.2; // half-gap in radians (~11°)
// share of the circle for the inhale (4 s / 6 s → 40 %): the inhale arc is shorter
const inRatio = () => inspS / (inspS + expS);
const arcPt = (phi) => [
  ARC.cx - ARC.r * Math.sin(phi),
  ARC.cy + ARC.r * Math.cos(phi),
];
function arcPath(a, b) {
  const [x1, y1] = arcPt(a),
    [x2, y2] = arcPt(b);
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${ARC.r} ${ARC.r} 0 ${b - a > Math.PI ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}
function drawArcs() {
  const m = 2 * Math.PI * inRatio();
  $("arc-in").setAttribute("d", arcPath(GAP, m - GAP));
  $("arc-out").setAttribute("d", arcPath(m + GAP, 2 * Math.PI - GAP));
  $("home-arc-in")?.setAttribute("d", arcPath(GAP, m - GAP));
  $("home-arc-out")?.setAttribute("d", arcPath(m + GAP, 2 * Math.PI - GAP));
  $("set-arc-in")?.setAttribute("d", arcPath(GAP, m - GAP));
  $("set-arc-out")?.setAttribute("d", arcPath(m + GAP, 2 * Math.PI - GAP));
}
/* Adaptive guide: the ball starts from the person's measured pace, a little slower,
 * then slows down cycle after cycle towards the target (inspS / expS), lengthening
 * the exhale relative to the inhale. Durations only change at the end of a cycle. */
const LEAD = 1.5; // breaths/min: the guide is always 1 to 2 breaths/min slower than the current breathing
const MIN_CYCLE = 5.5; // never faster than ~11 breaths/min, even in the middle of a crisis
const MAX_STEP = 0.15; // a cycle never changes by more than 15 % at once
const pacer = { phase: "in", start: 0, dIn: 2, dOut: 2, cycle: 4 };

function planCycle(first) {
  const user = Bio.userBreath();
  const tCycle = inspS + expS,
    tRatio = expS / (inspS + expS);
  let cyc = Math.min(
    tCycle,
    Math.max(60 / Math.max(1, 60 / user.cycle - LEAD), Math.min(tCycle, MIN_CYCLE)),
  );
  if (!first)
    cyc = Math.min(
      pacer.cycle * (1 + MAX_STEP),
      Math.max(pacer.cycle * (1 - MAX_STEP), cyc),
    );
  if (user.cycle >= tCycle) cyc = tCycle; // already slow enough: keep the target
  const ratio = Math.min(tRatio, Math.max(0.5, user.ratio || 0.5) + 0.05);
  pacer.cycle = cyc;
  pacer.dIn = cyc * (1 - ratio);
  pacer.dOut = cyc * ratio;
}
function resetPacer(now) {
  Bio.simFrame(0); // simulated breathing at the start of the scenario
  planCycle(true);
  pacer.phase = "in";
  pacer.start = now;
}
/* Position of the guide sec seconds after now, without moving the pacer: the guide sound is computed
 * a little ahead so that it is heard in sync with the ball. Past the end of the exhale the next cycle
 * is not planned yet: the current inhale duration is used as an estimate (lungs nearly empty there). */
function breathAhead(now, sec) {
  let el = Math.max(0, (now - pacer.start) / 1000 + sec),
    phase = pacer.phase;
  if (phase === "in" && el >= pacer.dIn) {
    phase = "out";
    el -= pacer.dIn;
  }
  if (phase === "out" && el >= pacer.dOut) {
    phase = "in";
    el -= pacer.dOut;
  }
  return {
    phase,
    u: Math.min(1, el / (phase === "in" ? pacer.dIn : pacer.dOut)),
  };
}
function breathAt(now) {
  let el = (now - pacer.start) / 1000;
  if (el < 0) el = 0;
  if (pacer.phase === "in" && el >= pacer.dIn) {
    pacer.phase = "out";
    pacer.start += pacer.dIn * 1000;
    el -= pacer.dIn;
  }
  if (pacer.phase === "out" && el >= pacer.dOut) {
    pacer.start += pacer.dOut * 1000;
    el -= pacer.dOut;
    planCycle(false);
    pacer.phase = "in";
  }
  if (pacer.phase === "in") {
    const u = Math.min(1, el / pacer.dIn);
    return { phase: "in", u, s: (inRatio() * (1 - Math.cos(u * Math.PI))) / 2 }; // bottom → left → top, slows down at the top
  }
  const u = Math.min(1, el / pacer.dOut);
  return {
    phase: "out",
    u,
    s: inRatio() + ((1 - inRatio()) * (1 - Math.cos(u * Math.PI))) / 2,
  }; // top → right → bottom, longer
}

/* ---------- Loop ---------- */
let running = false,
  lastFrame = 0;
function frame(now) {
  if (!running) return;
  try {
    step(now);
  } catch (e) {
    console.error(e);
  }
  requestAnimationFrame(frame);
}
const WIN_MIN = 0.55, // circle size at fast breathing (× its full size)
  WIN_BLUR = 10; // px of blur before the sharpness rises
const VIGNETTE_BREATH = 0.35; // how much the vignette opens / closes with each breath
const VIDEO_DELAY = 3; // s before the refuge may start to show
const MUSIC_RISE = 5; // %/s: at least 20 s from silence to full music
const MUSIC_DUCK = 0.6; // guide sound lowered by up to 60 % under the full music
let sessionT0 = 0,
  musicVol = 0;
function step(now) {
  // on the first frame, the requestAnimationFrame timestamp can precede the click: durations are clamped to 0
  const dt = Math.max(0, Math.min(0.1, (now - lastFrame) / 1000));
  lastFrame = now;
  Bio.step(dt);
  const { calm, stab } = Bio;

  const b = breathAt(now);
  // full circle: starts at the bottom middle, goes up the left (inhale),
  // comes back down the right (exhale, longer)
  const phi = 2 * Math.PI * b.s;
  const [x, y] = arcPt(phi);
  const ball = $("ball");
  ball.setAttribute("cx", x.toFixed(2));
  ball.setAttribute("cy", y.toFixed(2));
  // the line has gaps at the bottom and between inhale and exhale: the ball fades out while crossing them
  const toCut = Math.min(
    phi,
    2 * Math.PI - phi,
    Math.abs(phi - 2 * Math.PI * inRatio()),
  );
  ball.style.opacity = smooth(0.02, GAP * 1.8, toCut);

  // the centre shows up first, then the edges; never during the first seconds,
  // while YouTube may still be drawing its play / pause icons
  const intro = smooth(VIDEO_DELAY, VIDEO_DELAY + 2, (now - sessionT0) / 1000);
  const world = smooth(0.1, 0.5, stab) * intro;
  // the vignette breathes with the guide: it opens on the inhale, closes on the exhale
  const open = smooth(0.1, 0.8, stab),
    fill =
      b.phase === "in"
        ? (1 - Math.cos(b.u * Math.PI)) / 2
        : (1 + Math.cos(b.u * Math.PI)) / 2;
  drawVignette(
    Math.max(0, open + VIGNETTE_BREATH * (fill - 0.5) * smooth(0, 0.15, open)),
  );
  // if calm drops, only the guide comes back to lead again; nothing is taken away
  const guideFade = 1 - 0.85 * smooth(0.35, 1, calm);
  $("world-layer").style.opacity = world;
  // Create your refuge: the breathing window (Bio.win, src/biodata.js) — circle size = breathing rate,
  // colour = coherence + RMSSD, sharpness = tonic EDA (paused by phasic peaks); each only grows
  if (origin === "create") {
    const wv = Bio.win;
    $("world-layer").style.filter = `saturate(${(0.15 + 0.85 * wv.color).toFixed(3)}) blur(${(WIN_BLUR * (1 - wv.sharp)).toFixed(2)}px)`;
    $("guide").style.transform = `translate(-50%, -50%) scale(${(WIN_MIN + (1 - WIN_MIN) * wv.size).toFixed(3)})`;
  } else {
    $("world-layer").style.filter = "";
    $("guide").style.transform = "";
  }
  // once calm has fully come back, the breathing circle goes away completely (it returns if calm drops)
  $("guide").style.opacity = guideFade * (1 - smooth(0.85, 0.95, calm));
  // the "Breathe in / out" text leaves for good once calm has come back (progress, not current calm)
  $("cue").style.opacity = guideFade * (1 - smooth(0.5, 0.9, stab));
  $("cue").dataset.phase = b.phase; // "in" / "out" cross-fade (style.css)
  // the guide sound also steps back as the refuge's music rises, so that the music is heard
  BreathVoice.update(
    breathAhead(now, BreathVoice.lead() + SOUND_OFFSET),
    guideFade * (1 - MUSIC_DUCK * (musicVol / 100)),
  );
  Companion.update(b, guideFade, $("dim"));
  Particles.update(dt, calm, stab, fill);

  // the music follows progress, but never rises faster than MUSIC_RISE (no sudden entry)
  musicVol = Math.min(
    100 * smooth(0.05, 0.9, stab),
    musicVol + MUSIC_RISE * dt,
  );
  const vol = Math.round(musicVol);
  if (ytPlayer && ytReady) {
    ytPlayer.setVolume(Settings.muted ? 0 : vol * Settings.musicVolume);
    if (ytSeg && ytSeg.end && ytPlayer.getCurrentTime() >= ytSeg.end)
      ytPlayer.seekTo(ytSeg.start, true);
  }

  const pct = (x) => Math.round(x * 100) + " %";
  Settings.readout(
    Bio.readout() +
      `\nGuide ${(60 / pacer.cycle).toFixed(1)}/min, ${pacer.dIn.toFixed(1)} s in / ${pacer.dOut.toFixed(1)} s out` +
      `\nRefuge ${pct(world)} (full at progress 0.5)  ·  music ${vol} % (full at 0.9)  ·  guide ${pct(guideFade)} (15 % when calm = 1)`,
  );
}

/* ---------- Navigation ---------- */
function currentWorld() {
  return WORLDS.find((w) => w.id === worldId);
}
// link + excerpt of the refuge's video
function ytInfoFor(w) {
  if (!w.custom) return { id: w.video, start: w.start || 0, end: w.end };
  const info = parseYouTube(store.get("yt." + w.id, ""));
  if (!info) return null;
  const sg = store.get("seg." + w.id, {});
  if (sg.start != null) info.start = sg.start;
  if (sg.end != null) info.end = sg.end;
  return info;
}
// prepares the player in advance so that the video starts right away on "Breathe"
// "Breathe" is only available once that video is buffered (small loader in the button meanwhile)
let ytKey = null,
  startFallback = null;
const START_WAIT_MAX = 10000; // ms: if the video never buffers (autoplay blocked, slow network), never lock the person out
let startLoading = false;
function setStartLoading(on) {
  startLoading = on;
  $("refuge-circle").classList.toggle("loading", on && worldId === "mine");
  const b = $("start-btn");
  b.classList.toggle("loading", on);
  b.disabled = on;
  b.setAttribute("aria-busy", on);
}
function setStartReady(key) {
  if (key !== ytKey) return; // signal from a video that is no longer the selected one
  clearTimeout(startFallback);
  setStartLoading(false);
}
function preloadWorld() {
  const info = ytInfoFor(currentWorld());
  if (!info) {
    ytKey = null;
    clearTimeout(startFallback);
    setStartLoading(false);
    return;
  } // click shows the hint
  const key = info.id + ":" + info.start + ":" + info.end;
  if (key === ytKey) return;
  ytKey = key;
  setStartLoading(true);
  clearTimeout(startFallback);
  startFallback = setTimeout(() => setStartReady(key), START_WAIT_MAX);
  prepareVideo(info, key, localVideo(currentWorld()));
}
function alertField() {
  const el = document.querySelector(".world.selected .hint");
  if (el) {
    el.style.color = "#f88";
    setTimeout(() => (el.style.color = ""), 1500);
  }
}
function playWorldVideo(fromGesture = true) {
  if (!ytPlayer || !ytReady) return; // otherwise onReady will start the video
  ytWarming = false; // started during the warm-up: keep playing
  // outside a click, the browser blocks a video with sound (black screen): start muted
  if (!fromGesture) {
    ytPlayer.mute();
    document.addEventListener(
      "pointerdown",
      () => ytPlayer && ytPlayer.unMute(),
      { once: true },
    );
  } else ytPlayer.unMute();
  ytPlayer.setVolume(0); // after unMute, which may restore YouTube's remembered volume
  if (ytSeg.start) ytPlayer.seekTo(ytSeg.start, true);
  ytPlayer.playVideo();
}
// "Breathe" (v1) or the big circle (Create your refuge): straight into the exercise;
// from: where "Finish" goes back to
let origin = "v1";
$("start-btn").addEventListener("click", () => startSession("v1"));
// crisis: opened by the refuge home's check, "Finish" then reads "I feel better" (as on the game page)
function startSession(from, crisis = false) {
  const w = currentWorld();
  if (!ytInfoFor(w)) {
    alertField();
    return;
  }
  if (startLoading) return; // its video is still buffering (10 s at most)
  preloadWorld();
  // the refuge starts hidden: no fade from the previous session's opacity
  const layer = $("world-layer");
  layer.style.transition = "none";
  layer.style.opacity = 0;
  void layer.offsetWidth;
  layer.style.transition = "";
  $("stop-btn").textContent = crisis ? "I feel better" : "Finish";
  show("screen-breathe");
  pan = 0;
  layoutWorld();
  const now = performance.now();
  musicVol = 0;
  sessionT0 = lastFrame = now;
  Bio.start(now);
  resetPacer(now);
  BreathVoice.start(w.sound);
  running = true;
  requestAnimationFrame(frame);
  playWorldVideo();
  startParticles();
  origin = from;
}
// particles over the refuge: the game's preset ("auto"), fireflies for any other video or picture; none if off
function startParticles() {
  let w = currentWorld();
  const style = Settings.particleStyle === "auto" ? WORLD_PARTICLES[w?.id] || "fireflies" : Settings.particleStyle;
  Particles.start($("particles"), Settings.particles ? style : null);
}
particleListeners.push(() => current === "screen-breathe" && running && startParticles());
// "Finish": the screen fades to black with the music and the guide sound, then back to the refuge choice
const FADE_OUT = 1.5; // s
let finishing = false;
$("stop-btn").addEventListener("click", () => {
  if (finishing) return;
  finishing = true;
  running = false;
  Bio.stop();
  BreathVoice.fadeOut(FADE_OUT);
  const black = $("fade-black");
  black.style.transition = `opacity ${FADE_OUT}s linear`; // same linear ramp as the sound
  black.style.opacity = 1;
  const from = ytPlayer && ytReady ? ytPlayer.getVolume() : 0,
    t0 = performance.now();
  const tick = setInterval(() => {
    const k = Math.min(1, (performance.now() - t0) / (FADE_OUT * 1000));
    if (ytPlayer && ytReady) ytPlayer.setVolume(Math.round(from * (1 - k)));
    if (k < 1) return;
    clearInterval(tick);
    if (ytPlayer && ytReady) ytPlayer.pauseVideo();
    Particles.stop();
    BreathVoice.stop();
    Companion.stop($("dim"));
    if (origin === "create") openRefugeHome("create");
    else {
      show("screen-choose");
      renderWorlds();
    }
    black.style.transition = "none";
    black.style.opacity = 0;
    finishing = false;
  }, 50);
});

/* ---------- Settings (src/settings.js) ---------- */
mountSettings({
  parent: $("phone"),
  gear: $("gear"),
  veil: $("dim"),
  canOpen: () => !$("gear").hidden, // while breathing or calibrating
  // calibration length: only in "Create your refuge", the track that has a calibration
  calibration: () =>
    (mode === "create" &&
      ["screen-refuge", "screen-define", "screen-settings", "screen-calibrate"].includes(current)) ||
    (current === "screen-breathe" && origin === "create"),
});
// mute button of the breathing screen and the guide sound's volume follow the settings
Settings.onSound((st) => {
  BreathVoice.setVolume(st.muted ? 0 : st.guideVolume);
  $("mute-btn").classList.toggle("muted", st.muted);
  $("mute-btn").title = st.muted ? "Sound off" : "Sound on";
});
$("mute-btn").addEventListener("click", () =>
  Settings.setMuted(!Settings.muted),
);
drawArcs();

// checks at launch (and on every return to the refuge choice) that SimData is sending data
function checkSimData() {
  const el = $("sim-check");
  el.className = "sub";
  el.textContent = "Looking for SimData…";
  Settings.probe().then((ok) => {
    if (ok) {
      el.className = "sub ok";
      el.textContent = "● SimData connected";
    } else {
      el.className = "sub ko";
      el.innerHTML =
        "SimData is not running (" +
        Bio.wsUrl +
        ")." +
        (Bio.src === "auto" ? "<br>The simulation will be used instead." : "") +
        '<br><button class="link" id="sim-retry">Retry</button>';
      $("sim-retry").onclick = checkSimData;
    }
  });
}

/* ---------- Three tracks: v1 (prefilled videos), Create your refuge, In game ---------- */
const MINE = WORLDS.find((w) => w.id === "mine");
const MAX_MOMENTS = 4; // small circles under the refuge
const HOLD_MS = 700; // holding the refuge's circle changes its video
let mode = null; // what the refuge home shows: "create" or "game"
const previews = new Set(); // circle and calibration players, laid out again on resize

// In game: the v0 games; the two Hollow Knight ones lead to the game page (src/game.js), the others not yet.
// bench: its place there, and the circle's framing (on the knight) on the game's home
const BENCH = {
  // preview: the game page's opening framing (same video, zoom, ground line, fountain in the middle),
  // so that "Save as refuge" flows into the fountain screen
  hks: {
    place: "hot-spring",
    circle: { x: 0.575, y: 0.7, z: 2.4 },
    preview: { src: "videos/hk-hs-bg.mp4", zoom: 1.5, focusY: 0.553, focusX: 0.48 },
  },
};
// one Hollow Knight entry (Gwen, 15.12): it opens on Hot Spring in Deepnest, the place can be changed on the bench
BENCH.hk = BENCH.hks;
// parallax: the same game choice, but Hollow Knight is drawn in parallax (src/parallax.js): its tile shows the Hot Spring
// scene at the fountain (no video picture; the Hot Spring video only plays for its sound), it opens the parallax game page
const BENCH_PARALLAX = {
  hk: { page: "./game.html?parallax", scene: "hot-spring", sound: "videos/hk-hs-bg.mp4" },
};
let gameTrack = "game"; // "game" (In game) or "parallax": the game choice is the same screen
// game choice order: Minecraft first, then the two Hollow Knight, then the rest as in WORLDS (Gwen, 15.12)
const GAMES = (() => {
  const first = ["mc", "hk"],
    g = WORLDS.filter((w) => !w.custom && w.id !== "hks");
  return [...first.map((id) => g.find((w) => w.id === id)).filter(Boolean), ...g.filter((w) => !first.includes(w.id))];
})();
let gameId = null;

// "v1", "create", "game", "game/<id>", "parallax" or "parallax/<id>"; anything else: the landing
function route(r) {
  const [top, id] = r.split("/");
  if (top === "game" || top === "parallax") return openGames(id, top);
  const open = {
    v1: openV1,
    create: () => openRefugeHome("create"),
    game: () => openGames(),
  }[top];
  (open || openLanding)();
}
// the address follows the track, so that a reload (or the game page's back link) comes back to it
function setRoute(r) {
  history.replaceState(
    null,
    "",
    r ? "#" + r : location.pathname + location.search,
  );
}
function openLanding() {
  setRoute("");
  show("screen-home");
}
document
  .querySelectorAll("#tracks button")
  .forEach((b) => b.addEventListener("click", () => route(b.dataset.go)));

// the 16:9 picture el covers box, its focus point f at the centre (same framing as the breathing screen)
function fitImage(box, el, f) {
  const W = box.clientWidth,
    H = box.clientHeight;
  Object.assign(el.style, px(frameRect(W, H, W / 2, H / 2, f)));
}
/* The round box shows exactly what the breathing screen's circle will show, scaled down: the video is then much
 * larger than the box, so YouTube's title and logo stay outside it */
function fitCircle(box, el, f) {
  const ph = $("phone"),
    c = circleCenter(),
    d = ($("guide").getBoundingClientRect().width * 2 * ARC.r) / 300, // circle diameter on that screen
    r = frameRect(ph.clientWidth, ph.clientHeight, c.x, c.y, f),
    k = box.clientWidth / d;
  Object.assign(
    el.style,
    px({
      width: r.width * k,
      height: r.height * k,
      left: (r.left - c.x + d / 2) * k,
      top: (r.top - c.y + d / 2) * k,
    }),
  );
}

/* v1: the refuge choice */
function openV1() {
  setRoute("v1");
  worldId = store.get("world");
  show("screen-choose");
  renderWorlds();
  preloadWorld();
}
backTo["screen-choose"] = openLanding;
onLeave["screen-choose"] = () => {
  if (preview) {
    try {
      preview.destroy();
    } catch {}
    preview = null;
  }
};

/* In game: game choice, one game per screen (its local video), swipe or the side arrows to change game,
 * "Save as refuge" opens the game page (games with a bench place) or a breathing session in that world */
let gameIdx = 0;
function openGames(id, track = gameTrack) {
  gameTrack = track;
  const i = GAMES.findIndex((g) => g.id === id);
  if (i >= 0) gameIdx = i;
  show("screen-games");
  const box = $("games");
  box.innerHTML = "";
  GAMES.forEach((g) => {
    if (track === "parallax" && BENCH_PARALLAX[g.id]) return box.appendChild(parallaxSlide(g, BENCH_PARALLAX[g.id]));
    const sl = document.createElement("div");
    sl.className = "game-slide";
    sl.innerHTML = `<img class="bg" alt="" src="https://i.ytimg.com/vi/${g.video}/${g.thumb}.jpg">
      <video class="bg" muted loop playsinline preload="none" src="videos/${g.id}.mp4"></video>
      <h1 class="game-name">${g.name}</h1>
      <button class="game-save">Save as refuge</button>`;
    const pv = BENCH[g.id]?.preview;
    if (pv) {
      // same framing as the fountain: video height = zoom × screen height, its focus point in the middle
      const v = sl.querySelector("video");
      v.src = pv.src;
      v.classList.add("framed");
      Object.assign(v.style, {
        height: pv.zoom * 100 + "%",
        top: `calc(50% - ${pv.focusY * pv.zoom * 100}%)`,
        transform: `translateX(-${pv.focusX * 100}%)`,
      });
      sl.querySelector("img.bg").remove();
      sl.classList.add("fountain");
      // the character standing in the fountain, as on the game page (the person's idle sprite files,
      // public/bench/hero): feet just under the water line, the part below it hidden
      const hero = document.createElement("div");
      hero.className = "pv-hero";
      hero.innerHTML = `<img alt="" src="bench/hero/idle_01.png">`;
      sl.appendChild(hero);
    }
    // only the games with a game page (a bench place): the others show it greyed, not clickable
    const save = sl.querySelector(".game-save");
    if (BENCH[g.id]) save.addEventListener("click", () => saveGame(g));
    else save.disabled = true;
    box.appendChild(sl);
  });
  goGame(gameIdx);
}
// parallax: a tile drawn in parallax, as the game page opens (the character in the fountain, sparks drifting up);
// its <video> stays for the game's sound only (hidden), so the tile plays and fades like the others
function parallaxSlide(g, b) {
  const sl = document.createElement("div");
  sl.className = "game-slide fountain";
  sl.innerHTML = `<canvas class="bg pv-scene"></canvas>
    <video class="bg sound-only" muted loop playsinline preload="none" src="${b.sound}"></video>
    <div class="pv-hero"><img alt="" src="bench/hero/idle_01.png"></div>
    <h1 class="game-name">${g.name}</h1>
    <button class="game-save">Save as refuge</button>`;
  sl.querySelector(".game-save").addEventListener("click", () => saveGame(g));
  const cv = sl.querySelector("canvas"),
    ctx = cv.getContext("2d");
  let scene = null;
  loadScene(SCENES[b.scene]).then((s) => (scene = s));
  const draw = (now) => {
    if (!sl.isConnected) return; // the game choice was left or rebuilt
    requestAnimationFrame(draw);
    const W = cv.clientWidth,
      H = cv.clientHeight,
      dpr = Math.min(2, devicePixelRatio || 1);
    if (!scene || !W || !H) return;
    if (cv.width !== Math.round(W * dpr)) (cv.width = Math.round(W * dpr)), (cv.height = Math.round(H * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#0b0f22";
    ctx.fillRect(0, 0, W, H);
    // the camera on the fountain (the middle of the spring), as on the game page
    const cam = sceneCam(scene, 0.485 * scene.w, W / H);
    drawScene(ctx, W, H, scene, cam, now, false);
    drawScene(ctx, W, H, scene, cam, now, true);
  };
  requestAnimationFrame(draw);
  return sl;
}
// the parallax tile as it is on screen (scene, its two vignettes, the character wading), as a JPEG data URL: the
// game page shows it first, so that the passage from the game choice never goes through black
function tileSnapshot(sl) {
  const cv = sl.querySelector("canvas.pv-scene");
  if (!cv || !cv.width) return null;
  const box = cv.getBoundingClientRect(),
    k = cv.width / box.width,
    W = cv.width,
    H = cv.height,
    out = document.createElement("canvas");
  out.width = W;
  out.height = H;
  const g = out.getContext("2d");
  g.drawImage(cv, 0, 0);
  // ::after: circle at 50% 62%, transparent 26% → black 0.82 at 80% (of the distance to the farthest corner)
  let cx = W / 2,
    cy = 0.62 * H,
    R = Math.hypot(W / 2, cy);
  let v = g.createRadialGradient(cx, cy, 0, cx, cy, R);
  v.addColorStop(0.26, "rgba(0,0,0,0)");
  v.addColorStop(0.8, "rgba(0,0,0,0.82)");
  v.addColorStop(1, "rgba(0,0,0,0.82)");
  g.fillStyle = v;
  g.fillRect(0, 0, W, H);
  // ::before: 160 % box, circle at its centre, transparent 30 % → black 0.75 at 70 %, breathing in scale
  const m = getComputedStyle(sl, "::before").transform.match(/matrix\(([-\d.e]+)/),
    s = m ? +m[1] : 1;
  cy = H / 2;
  R = Math.hypot(0.8 * W, 0.8 * H) * s;
  v = g.createRadialGradient(cx, cy, 0, cx, cy, R);
  v.addColorStop(0.3, "rgba(0,0,0,0)");
  v.addColorStop(0.7, "rgba(0,0,0,0.75)");
  v.addColorStop(1, "rgba(0,0,0,0.75)");
  g.fillStyle = v;
  g.fillRect(0, 0, W, H);
  // the character, clipped at the water line like its box
  const hb = sl.querySelector(".pv-hero"),
    im = hb?.querySelector("img");
  if (im?.complete) {
    const c = hb.getBoundingClientRect(),
      r = im.getBoundingClientRect();
    g.save();
    g.beginPath();
    g.rect((c.left - box.left) * k, (c.top - box.top) * k, c.width * k, c.height * k);
    g.clip();
    g.drawImage(im, (r.left - box.left) * k, (r.top - box.top) * k, r.width * k, r.height * k);
    g.restore();
  }
  try {
    return out.toDataURL("image/jpeg", 0.85);
  } catch {
    return null;
  }
}
// idle animation of the preview's character (6 frames/s, like the game page)
setInterval(() => {
  const k = (Math.floor(performance.now() / 166) % 5) + 1;
  document.querySelectorAll(".pv-hero img").forEach((im) => (im.src = `bench/hero/idle_0${k}.png`));
}, 166);
function goGame(i) {
  // no wrap-around: the first and last games stop there (their arrow is hidden)
  gameIdx = Math.max(0, Math.min(GAMES.length - 1, i));
  $("game-prev").style.visibility = gameIdx === 0 ? "hidden" : "";
  $("game-next").style.visibility = gameIdx === GAMES.length - 1 ? "hidden" : "";
  setRoute(gameTrack + "/" + GAMES[gameIdx].id);
  const box = $("games");
  box.style.transform = `translateX(${-100 * gameIdx}%)`;
  box.querySelectorAll(".game-slide").forEach((sl, k) => {
    const v = sl.querySelector("video");
    if (k === gameIdx) {
      // each game plays with its own sound (its video's), faded in; the others fade out
      v.muted = false;
      fadeVol(v, gameVol(), 1.2);
      v.play().then(() => sl.classList.add("playing")).catch(() => {
        // no sound allowed yet (no touch on this page): play muted, sound on the first touch
        v.muted = true;
        tapForSound();
        v.play().then(() => sl.classList.add("playing")).catch(() => {});
      });
    } else fadeVol(v, 0, 0.6, () => v.pause());
  });
}
// volume fades of the game choice's videos
const GAME_VOL = 1;
const gameVol = () => (Settings.muted ? 0 : GAME_VOL * Settings.musicVolume); // the "video sound" setting
Settings.onSound(() => {
  const v = document.querySelectorAll(".game-slide video")[gameIdx];
  if (v && !v.paused && current === "screen-games") v.volume = gameVol();
});
function fadeVol(v, to, s, done) {
  cancelAnimationFrame(v._fade);
  const from = v.volume,
    t0 = performance.now();
  const step = (now) => {
    const k = Math.min(1, (now - t0) / 1000 / s);
    v.volume = from + (to - from) * k;
    if (k < 1) v._fade = requestAnimationFrame(step);
    else done && done();
  };
  if (to > 0 && v.paused) v.volume = 0, (v._fade = requestAnimationFrame(step));
  else v._fade = requestAnimationFrame(step);
}
function stopGameSound(s = 0.6) {
  document.querySelectorAll(".game-slide video").forEach((v) => fadeVol(v, 0, s, () => v.pause()));
}
// browsers refuse sound before the first touch / click / key on the page (autoplay rule):
// the video then plays muted with a "Tap for sound" hint, and the first touch turns the sound on
const soundOn = () => {
  const v = document.querySelectorAll(".game-slide video")[gameIdx];
  document.getElementById("tap-sound")?.remove();
  if (v && v.muted && current === "screen-games") {
    v.muted = false;
    v.volume = 0;
    v.play().catch(() => {});
    fadeVol(v, gameVol(), 1.2);
  }
};
window.addEventListener("pointerdown", soundOn, true);
window.addEventListener("keydown", soundOn, true);
function tapForSound() {
  if (document.getElementById("tap-sound")) return;
  const t = document.createElement("div");
  t.id = "tap-sound";
  t.textContent = "Tap for sound";
  t.style.cssText =
    "position:fixed;top:calc(env(safe-area-inset-top) + 14px);left:50%;transform:translateX(-50%);z-index:20;" +
    "font-size:.85rem;color:#ddd;letter-spacing:.05em;opacity:.8;pointer-events:none;text-shadow:0 0 8px #000";
  document.body.appendChild(t);
}
function saveGame(g) {
  const bp = gameTrack === "parallax" && BENCH_PARALLAX[g.id];
  if (bp) {
    // no black: only the interface fades out, the scene stays; the game page opens on a snapshot of this tile
    // and cross-fades into its own scene while its interface fades in
    document.body.classList.add("ui-out");
    stopGameSound(0.6);
    setTimeout(() => {
      const sl = document.querySelectorAll(".game-slide")[gameIdx],
        snap = sl && tileSnapshot(sl);
      try {
        // with where the tile was in the window (on a computer the game choice is a phone-sized frame, the game
        // page fills the window): the game page puts the picture back at the same place and size, so nothing zooms
        const r = sl.getBoundingClientRect();
        if (snap)
          sessionStorage.setItem(
            "parallax-snap",
            JSON.stringify({ src: snap, x: r.left, y: r.top, w: r.width, h: r.height, vw: innerWidth, vh: innerHeight }),
          );
      } catch {}
      location.href = bp.page;
    }, 550);
    return;
  }
  if (BENCH[g.id]) {
    // fade to black, then the fountain picks up the video where the preview was
    const v = document.querySelectorAll(".game-slide video")[gameIdx],
      t = v && BENCH[g.id].preview ? "&t=" + v.currentTime.toFixed(2) : "";
    const veil = document.createElement("div");
    veil.style.cssText = "position:fixed;inset:0;background:#000;opacity:0;transition:opacity .6s ease;z-index:99;pointer-events:none";
    document.body.appendChild(veil);
    requestAnimationFrame(() => (veil.style.opacity = 1));
    stopGameSound(0.6);
    setTimeout(() => (location.href = "./game.html?place=" + BENCH[g.id].place + t), 650);
    return;
  }
  store.set("world", g.id);
  worldId = g.id;
  startSession("v1");
}
$("game-prev").addEventListener("click", () => goGame(gameIdx - 1));
$("game-next").addEventListener("click", () => goGame(gameIdx + 1));
{
  // swipe
  let x0 = null;
  const sc = $("screen-games");
  sc.addEventListener("pointerdown", (e) => (x0 = e.clientX));
  sc.addEventListener("pointerup", (e) => {
    if (x0 == null) return;
    const dx = e.clientX - x0;
    x0 = null;
    if (Math.abs(dx) > 40) goGame(gameIdx + (dx < 0 ? 1 : -1));
  });
}
backTo["screen-games"] = openLanding;
// coming back to the game choice from the history (page kept in memory): its interface is shown again
addEventListener("pageshow", () => document.body.classList.remove("ui-out"));
onLeave["screen-games"] = () => (stopGameSound(0.4), document.getElementById("tap-sound")?.remove()); // leaving the game choice (back, or a session): its sound fades

/* Create your refuge: the saved refuge (big circle) and moments (small circles) */
function savedRefuge() {
  const url = store.get("yt." + MINE.id, "");
  if (!url) return null;
  const sg = store.get("seg." + MINE.id, {});
  const f = framing(MINE);
  return {
    url,
    start: sg.start ?? null,
    end: sg.end ?? null,
    x: f.x,
    y: f.y,
    z: f.z,
  };
}
// what a player needs: { id, start, end } and the framing { x, y, z }
function playable(s) {
  const info = s && parseYouTube(s.url);
  return (
    info && {
      id: info.id,
      start: s.start ?? info.start,
      end: s.end,
      ...frameOf(s),
    }
  );
}
// framing of a refuge or moment: focus point (x, y) and zoom, the custom video's defaults if not set
const frameOf = (s) => ({
  x: s.x ?? 0.5,
  y: s.y ?? 0.5,
  z: s.z ?? MINE.zoom,
});
const moments = () => store.get("moments." + MINE.id, []);

/* A looped excerpt of a YouTube video framed in a box (circles, calibration), muted: the caller may unmute it */
function circlePlayer(box, v, onReady, fit = fitCircle, coverDelay = CIRCLE_COVER_DELAY) {
  const pv = box.querySelector(".pv"),
    cover = box.querySelector(".yt-cover");
  pv.innerHTML = "<div></div>";
  resetCover(cover);
  const p = { v, player: null, ready: false };
  p.layout = () => {
    const ifr = pv.querySelector("iframe");
    if (ifr) fit(box, ifr, frameOf(p.v));
  };
  p.seek = (t) => p.ready && p.player.seekTo(t, true);
  p.destroy = () => {
    previews.delete(p);
    clearInterval(p.timer);
    try {
      p.player?.destroy();
    } catch {}
    pv.innerHTML = "";
    resetCover(cover);
  };
  previews.add(p);
  loadYtApi().then(() => {
    if (!previews.has(p)) return; // left meanwhile
    p.player = new YT.Player(pv.firstChild, {
      videoId: v.id,
      playerVars: {
        autoplay: 1,
        mute: 1,
        controls: 0,
        disablekb: 1,
        modestbranding: 1,
        rel: 0,
        playsinline: 1,
        start: Math.floor(v.start || 0),
        iv_load_policy: 3,
        fs: 0,
      },
      events: {
        onReady: (e) => {
          p.ready = true;
          e.target.mute();
          e.target.playVideo();
          p.layout();
          onReady?.(p);
        },
        onStateChange: (e) => {
          updateCover(cover, e.data, coverDelay);
          if (e.data === PS.ENDED) {
            p.seek(p.v.start || 0);
            e.target.playVideo();
          }
        },
      },
    });
  });
  // end of the excerpt: back to its start
  p.timer = setInterval(() => {
    if (p.ready && p.v.end != null && p.player.getCurrentTime() >= p.v.end)
      p.seek(p.v.start || 0);
  }, 250);
  return p;
}
// In game: the game's local video in the circle (its YouTube frame while it loads, or if the file is missing)
function videoPreview(box, w, f) {
  const pv = box.querySelector(".pv"),
    cover = box.querySelector(".yt-cover");
  cover.classList.add("off");
  pv.innerHTML = "<video muted loop autoplay playsinline></video>";
  const el = pv.firstChild;
  el.poster = `https://i.ytimg.com/vi/${w.video}/${w.thumb}.jpg`;
  el.src = localVideo(w);
  el.muted = true;
  el.play().catch(() => {});
  const p = {
    layout: () => fitImage(box, el, f),
    destroy: () => {
      previews.delete(p);
      el.pause();
      el.removeAttribute("src");
      el.load();
      pv.innerHTML = "";
      resetCover(cover);
    },
  };
  previews.add(p);
  requestAnimationFrame(p.layout);
  return p;
}

/* Refuge home: the refuge in the big circle, the moments in the small ones below.
 * Create: empty circle with a "+" → link, excerpt, framing, calibration; then the circle starts a session
 * (hold it to change the video) and up to 4 moments can be added. In game: the circle opens the game. */
let homePv = null;
function openRefugeHome(m, game) {
  const from = current;
  mode = m;
  if (m === "game") gameId = game;
  setRoute(m === "game" ? "game/" + game : "create");
  show("screen-refuge");
  homePv?.destroy();
  homePv = null;
  const circle = $("refuge-circle"),
    refuge = m === "create" ? playable(savedRefuge()) : null;
  circle.classList.toggle("empty", m === "create" && !refuge);
  circle.setAttribute(
    "aria-label",
    m === "game"
      ? "Play"
      : refuge
        ? "Breathe (hold to change)"
        : "Add your refuge",
  );
  if (m === "game") {
    homePv = videoPreview(
      circle,
      WORLDS.find((w) => w.id === game),
      BENCH[game].circle,
    );
  } else if (refuge) {
    homePv = circlePlayer(circle, refuge);
    worldId = MINE.id;
    preloadWorld(); // the session's video buffers meanwhile
  }
  setStartLoading(startLoading);
  renderMoments(m, refuge);
  // like the in-game refuge: opening it from the landing first reads the biodata (loading);
  // calm → the rest of the interface appears, crisis → straight into a breathing session
  if (m === "create" && refuge && from === "screen-home") homeCheck();
}
const HOME_CHECK_S = 8; // s of biodata read on opening (crisis: Bio.crisis, src/biodata.js)
let homeChecking = null;
function homeCheck() {
  clearInterval(homeChecking);
  const scr = $("screen-refuge");
  scr.classList.add("checking");
  document.body.classList.add("home-checking");
  const t0 = performance.now();
  Bio.start(t0, true); // launch check
  homeChecking = setInterval(() => {
    if (current !== "screen-refuge") return endHomeCheck(); // left meanwhile
    Bio.step(0.2);
    if ((performance.now() - t0) / 1000 < HOME_CHECK_S) return;
    const crisis = Bio.crisis;
    endHomeCheck();
    if (crisis) {
      // wait for the session's video if it is still buffering
      const go = () => (startLoading ? setTimeout(go, 300) : enterSession(true));
      go();
    }
  }, 200);
}
function endHomeCheck() {
  clearInterval(homeChecking);
  homeChecking = null;
  Bio.stop();
  $("screen-refuge").classList.remove("checking");
  document.body.classList.remove("home-checking");
}
onLeave["screen-refuge"] = () => {
  homePv?.destroy();
  homePv = null;
  clearTimeout(entering);
  entering = null;
  $("screen-refuge").classList.remove("entering");
  document.body.classList.remove("home-entering");
};
/* From the refuge home to the exercise, without a cut: the dimming around the circle darkens to black and its
 * clear centre closes, the rest of the interface fades out, only the arcs stay (they become the guide), then
 * the breathing screen starts from black (style.css: #screen-refuge.entering) */
const ENTER_S = 1.6;
let entering = null;
function enterSession(crisis = false) {
  if (entering) return;
  // video still buffering or missing: no transition, startSession waits or shows its hint
  if (startLoading || !ytInfoFor(currentWorld())) return startSession("create", crisis);
  const scr = $("screen-refuge");
  scr.style.setProperty("--enter", ENTER_S + "s");
  scr.classList.add("entering");
  document.body.classList.add("home-entering");
  entering = setTimeout(() => {
    entering = null;
    if (current === "screen-refuge") startSession("create", crisis);
  }, ENTER_S * 1000);
}
backTo["screen-refuge"] = () => (mode === "game" ? openGames() : openLanding());

function renderMoments(m, refuge) {
  const box = $("moments");
  box.innerHTML = "";
  if (m === "create" && !refuge) return; // moments come once the refuge is set
  const list = m === "create" ? moments() : [];
  // defined moments: shown only for now (not clickable)
  list.forEach((mo, i) => {
    const info = parseYouTube(mo.url);
    if (!info) return;
    const el = document.createElement("div");
    el.className = "small-circle filled";
    // its picture is clipped in an inner circle so that the caption can sit under it
    const clip = document.createElement("div");
    clip.className = "clip";
    const cap = document.createElement("span");
    cap.className = "caption";
    cap.textContent = i === 0 ? "Dizziness" : "Moment " + (i + 1);
    el.style.setProperty("--slot", box.children.length); // place on the arc
    const img = document.createElement("img");
    img.alt = "";
    // a frame from the middle of the video; YouTube's own thumbnail if there is none
    img.onerror = () => {
      img.onerror = null;
      img.src = `https://i.ytimg.com/vi/${info.id}/mqdefault.jpg`;
    };
    img.src = `https://i.ytimg.com/vi/${info.id}/mq2.jpg`;
    clip.appendChild(img);
    el.append(clip, cap);
    box.appendChild(el);
    requestAnimationFrame(() => fitCircle(el, img, frameOf(mo)));
  });
  if (list.length < MAX_MOMENTS) {
    const add = document.createElement("button");
    add.className = "small-circle add";
    add.style.setProperty("--slot", box.children.length);
    add.setAttribute("aria-label", "Add a moment");
    add.innerHTML = '<span class="plus"></span>';
    if (m === "game")
      add.disabled = true; // in game: shown, not clickable yet
    else add.addEventListener("click", () => openDefine("moment", list.length));
    box.appendChild(add);
  }
}

// big circle: a tap opens (game), starts a session or adds the refuge; holding it changes the refuge
{
  const circle = $("refuge-circle");
  let hold = null,
    held = false;
  circle.addEventListener("pointerdown", () => {
    held = false;
    clearTimeout(hold);
    if (mode === "create" && savedRefuge())
      hold = setTimeout(() => {
        held = true;
        openDefine("refuge");
      }, HOLD_MS);
  });
  for (const ev of ["pointerup", "pointerleave", "pointercancel"])
    circle.addEventListener(ev, () => clearTimeout(hold));
  circle.addEventListener("contextmenu", (e) => e.preventDefault());
  circle.addEventListener("click", () => {
    if (held) return;
    if (mode === "game") {
      location.href = "./game.html?place=" + BENCH[gameId].place;
      return;
    }
    if (savedRefuge()) enterSession();
    else openDefine("refuge");
  });
  circle.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      circle.click();
    }
  });
}

/* Link of a video (refuge or moment) */
let draft = null; // { kind: "refuge" | "moment", index, url, start, end, x }, saved on "Save"
function openDefine(kind, index) {
  const cur = kind === "refuge" ? savedRefuge() : moments()[index];
  draft = {
    kind,
    index,
    url: cur?.url || "",
    start: cur?.start ?? null,
    end: cur?.end ?? null,
    ...frameOf(cur || {}),
  };
  $("define-q").textContent =
    kind === "refuge"
      ? "What is your virtual refuge?"
      : index === 0
      ? "Which moment of a game made you feel dizzy? (vertigo, heights, spinning…)" // first moment: dizziness
      : "Which part took your breath away?";
  $("define-url").value = draft.url;
  $("define-err").textContent = "";
  show("screen-define");
}
backTo["screen-define"] = () => openRefugeHome("create");
$("define-next").addEventListener("click", () => {
  const url = $("define-url").value.trim(),
    info = parseYouTube(url);
  if (!info) {
    $("define-err").textContent = "Paste a YouTube link";
    return;
  }
  // another video: its excerpt starts over (at the link's ?t= if there is one)
  if (url !== draft.url)
    Object.assign(draft, { url, start: info.start, end: null });
  openSettings();
});
$("define-url").addEventListener("keydown", (e) => {
  if (e.key === "Enter") $("define-next").click();
});

/* Excerpt (two handles on the video's length) and horizontal framing, previewed in the circle */
let setPv = null,
  duration = 0; // s, 0 while unknown
function openSettings() {
  show("screen-settings");
  setPv?.destroy();
  setPv = null;
  const v = playable(draft);
  draft.start = v.start;
  applyFrame(v); // within what the video allows
  showExcerpt(0);
  setPv = circlePlayer($("set-circle"), v, waitDuration);
}
onLeave["screen-settings"] = () => {
  setPv?.destroy();
  setPv = null;
};
backTo["screen-settings"] = () => show("screen-define");
// YouTube only knows the length once the video has loaded
function waitDuration(p, tries = 0) {
  const d = p.player.getDuration?.() || 0;
  if (d > 0) showExcerpt(d);
  else if (tries < 40 && previews.has(p))
    setTimeout(() => waitDuration(p, tries + 1), 250);
}
function showExcerpt(d) {
  duration = Math.floor(d);
  const s = $("set-start"),
    e = $("set-end");
  s.disabled = e.disabled = !duration;
  if (duration) {
    s.max = e.max = duration;
    s.value = Math.min(draft.start || 0, duration - 1);
    e.value = draft.end ?? duration;
  }
  paintExcerpt();
}
function paintExcerpt() {
  const s = duration ? +$("set-start").value : draft.start || 0,
    e = duration ? +$("set-end").value : draft.end,
    d = duration || 1;
  $("set-start-v").textContent = fmtTime(s);
  $("set-end-v").textContent =
    e == null || (duration && e >= duration) ? "end" : fmtTime(e);
  const sel = document.querySelector(".range2 .sel");
  sel.style.left = duration ? (s / d) * 100 + "%" : "0";
  sel.style.right = duration ? 100 - (e / d) * 100 + "%" : "0";
}
$("set-start").addEventListener("input", () => {
  const s = $("set-start"),
    e = $("set-end");
  if (+s.value > +e.value - 1) s.value = +e.value - 1;
  draft.start = setPv.v.start = +s.value;
  setPv.seek(draft.start);
  paintExcerpt();
});
$("set-end").addEventListener("input", () => {
  const s = $("set-start"),
    e = $("set-end");
  if (+e.value < +s.value + 1) e.value = +s.value + 1;
  draft.end = setPv.v.end = +e.value >= duration ? null : +e.value;
  setPv.seek(Math.max(draft.start, +e.value - 3)); // plays the last seconds before the loop
  paintExcerpt();
});
/* Framing by touch: one finger drags the video, two fingers pinch to zoom (the mouse wheel on a computer).
 * The video follows the finger; the focus point is kept where the video can still move (no dead zone). */
const ZOOM_MIN = 1,
  ZOOM_MAX = 3;
// size of the video on the breathing screen at zoom z, and the circle's centre there
function sessionVideo(z) {
  const ph = $("phone"),
    W = ph.clientWidth,
    H = ph.clientHeight,
    vh = Math.max(H, (W * 9) / 16) * z;
  return { W, H, vw: (vh * 16) / 9, vh, c: circleCenter() };
}
function clampFrame(f) {
  f.z = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, f.z));
  const { W, H, vw, vh, c } = sessionVideo(f.z);
  f.x = Math.min((c.x - W + vw) / vw, Math.max(c.x / vw, f.x));
  f.y = Math.min((c.y - H + vh) / vh, Math.max(c.y / vh, f.y));
  return f;
}
// v: the draft (or the player's copy of it); both keep the same framing
function applyFrame(v) {
  const f = clampFrame({ x: v.x, y: v.y, z: v.z });
  Object.assign(draft, f);
  Object.assign(v, f);
  if (setPv) {
    Object.assign(setPv.v, f);
    setPv.layout();
  }
}
{
  const scr = $("screen-settings"),
    pts = new Map(); // pointers down: id → position
  let g0 = null; // gesture start: framing, middle of the fingers, distance between them
  const mid = (p) => ({
    x: p.reduce((a, q) => a + q.x, 0) / p.length,
    y: p.reduce((a, q) => a + q.y, 0) / p.length,
  });
  const dist = (p) =>
    p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0;
  const begin = () => {
    const p = [...pts.values()];
    g0 = { f: { x: draft.x, y: draft.y, z: draft.z }, m: mid(p), d: dist(p) };
  };
  scr.addEventListener("pointerdown", (e) => {
    if (!setPv || e.target.closest("#set-controls, #back-btn")) return;
    try {
      scr.setPointerCapture(e.pointerId); // keeps following the finger past the screen's edge
    } catch {}
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    begin(); // a finger added: the gesture starts again from here
  });
  scr.addEventListener("pointermove", (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = [...pts.values()],
      m = mid(p),
      f = { ...g0.f };
    if (p.length > 1 && g0.d) f.z = g0.f.z * (dist(p) / g0.d);
    f.z = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, f.z));
    // the circle on this screen may be smaller than on the breathing screen: finger px → video px there
    const k =
        $("set-circle").clientWidth /
        (($("guide").getBoundingClientRect().width * 2 * ARC.r) / 300),
      { vw, vh } = sessionVideo(f.z);
    f.x -= (m.x - g0.m.x) / k / vw;
    f.y -= (m.y - g0.m.y) / k / vh;
    applyFrame(f);
  });
  const up = (e) => {
    if (!pts.delete(e.pointerId)) return;
    if (pts.size) begin(); // one finger left: it goes on moving from where the video is
  };
  scr.addEventListener("pointerup", up);
  scr.addEventListener("pointercancel", up);
  scr.addEventListener(
    "wheel",
    (e) => {
      if (!setPv) return;
      e.preventDefault();
      applyFrame({
        x: draft.x,
        y: draft.y,
        z: draft.z * Math.exp(-e.deltaY * 0.0015),
      });
    },
    { passive: false },
  );
}
$("set-save").addEventListener("click", () => {
  const { url, start, end, x, y, z } = draft;
  if (draft.kind === "refuge") {
    store.set("yt." + MINE.id, url);
    store.set("seg." + MINE.id, end == null ? { start } : { start, end });
    store.set("frame." + MINE.id, { x, y, z });
    openCalibration();
  } else {
    const list = moments();
    list[draft.index] = { url, start, end, x, y, z };
    store.set("moments." + MINE.id, list.slice(0, MAX_MOMENTS));
    openRefugeHome("create");
  }
});

/* Calibration: the refuge in full with its sound while the person breathes normally (1 min, shorter in the
 * settings for testing), then back to the refuge home. With SimData, the resting values are saved. */
const CAL_VOL = 50, // video sound during the calibration (%)…
  CAL_RISE = 6; // …reached slowly, in s
let cal = null;
function openCalibration() {
  show("screen-calibrate");
  const black = $("cal-black");
  black.style.transition = "none";
  black.style.opacity = 0;
  $("cal-bar").firstElementChild.style.width = "0";
  Bio.probe(); // connects to SimData if it runs, for the resting values
  const c = { t0: performance.now(), samples: [], ending: false };
  c.p = circlePlayer(
    $("screen-calibrate"),
    playable(savedRefuge()),
    (p) => {
      p.player.unMute();
      p.player.setVolume(0);
    },
    fitImage,
    800, // calibration: the picture comes in quickly (no long black at the start)
  ); // in full, like the breathing screen
  c.timer = setInterval(() => calTick(c), 200);
  cal = c;
}
function calTick(c) {
  const t = (performance.now() - c.t0) / 1000,
    k = Math.min(1, t / Settings.calibS);
  $("cal-bar").firstElementChild.style.width = (k * 100).toFixed(1) + "%";
  if (c.p.ready && !c.ending)
    c.p.player.setVolume(
      Settings.muted
        ? 0
        : Math.round(
            CAL_VOL * Settings.musicVolume * Math.min(1, t / CAL_RISE),
          ),
    );
  const sample = Bio.sample();
  if (sample) c.samples.push(sample);
  if (k >= 1 && !c.ending) endCalibration(c);
}
// the screen fades to black with the sound (as "Finish"), then the refuge home
function endCalibration(c) {
  c.ending = true;
  saveBaseline(c.samples);
  const black = $("cal-black");
  black.style.transition = `opacity ${FADE_OUT}s linear`;
  black.style.opacity = 1;
  const from = c.p.ready ? c.p.player.getVolume() : 0,
    t0 = performance.now();
  const fade = setInterval(() => {
    const k = Math.min(1, (performance.now() - t0) / (FADE_OUT * 1000));
    if (cal !== c) return clearInterval(fade); // left meanwhile
    if (c.p.ready) c.p.player.setVolume(Math.round(from * (1 - k)));
    if (k < 1) return;
    clearInterval(fade);
    openRefugeHome("create");
  }, 50);
}
function stopCalibration() {
  if (!cal) return;
  clearInterval(cal.timer);
  cal.p.destroy();
  cal = null;
}
onLeave["screen-calibrate"] = stopCalibration;
backTo["screen-calibrate"] = () => openRefugeHome("create");
// resting values (SimData only, not saved with the simulation); not used yet
function saveBaseline(samples) {
  if (!samples.length) return;
  const mean = (k) => {
    const v = samples
      .map((s) => s[k])
      .filter((x) => typeof x === "number" && !isNaN(x));
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const cycle = mean("cycle");
  store.set("baseline." + MINE.id, {
    bpm: mean("bpm"),
    coh: mean("coh"),
    rmssd: mean("rmssd"),
    rate: cycle ? 60 / cycle : null,
    at: Date.now(),
  });
}

// first screen: from the address (#v1, #create, #game, #game/hk, #parallax, #parallax/hk: the game page comes back there), landing otherwise
route(location.hash.slice(1));
Settings.probe(); // is SimData running? (otherwise the simulation is used)

// demo shortcut: a double-click on a YouTube link field fills it with Gwen's video
const DEMO_URL = "https://www.youtube.com/watch?v=GexxCkuNY9U&list=RDGexxCkuNY9U",
  DEMO_DIZZY_URL = "https://www.youtube.com/watch?v=AmxcaboMzbU&list=RDAmxcaboMzbU";
const demoField = (e) => e.target.closest?.("#define-url, input.url");
let filledAt = 0;
function fillDemo(inp) {
  if (performance.now() - filledAt < 600) return; // a double tap that also fires dblclick: filled once
  filledAt = performance.now();
  // the first moment (dizziness) gets its own video
  inp.value = inp.id === "define-url" && draft?.kind === "moment" && draft.index === 0 ? DEMO_DIZZY_URL : DEMO_URL;
  inp.dispatchEvent(new Event("input", { bubbles: true }));
  inp.dispatchEvent(new Event("change", { bubbles: true }));
}
// mouse: the browser's double-click
document.addEventListener("dblclick", (e) => {
  const inp = demoField(e);
  if (inp) fillDemo(inp);
});
// touch (Android): no dblclick on a text field (a double tap selects a word), so two taps on the same field
// within 400 ms, close to each other
let lastTap = null;
document.addEventListener("pointerup", (e) => {
  if (e.pointerType === "mouse") return;
  const inp = demoField(e),
    t = performance.now();
  if (inp && lastTap?.inp === inp && t - lastTap.t < 400 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 40) {
    lastTap = null;
    return fillDemo(inp); // (setting the value also drops the word the double tap selected)
  }
  lastTap = inp ? { inp, t, x: e.clientX, y: e.clientY } : null;
});

/* Reset of prototype 2 or 3 (first tap asks, second tap within 3 s resets), settings kept */
{
  const btn = $("reset-proto");
  let armed = 0;
  btn.addEventListener("click", () => {
    if (performance.now() - armed > 3000) {
      armed = performance.now();
      btn.textContent = "Reset? Tap again";
      setTimeout(() => (btn.textContent = "Reset"), 3000);
      return;
    }
    armed = 0;
    btn.textContent = "Reset";
    const keys = Object.keys(localStorage);
    if (current === "screen-games") {
      // In game (or Parallax): the refuge page starts over (tutorial, symptoms, places, saved refuge)
      const pre = gameTrack === "parallax" ? "bench-parallax." : "bench.";
      keys.filter((k) => k.startsWith(pre) || k === "refuge.bench").forEach((k) => localStorage.removeItem(k));
    } else {
      // Create your refuge: its video, excerpt, framing and moments
      keys.filter((k) => k.startsWith("breather.") && k.includes("." + MINE.id)).forEach((k) => localStorage.removeItem(k));
      openRefugeHome("create");
    }
  });
}

/* quick controls (top right): they drive the settings panel's own inputs, so both stay in step */
{
  const panel = (id) => Settings.el?.querySelector("#" + id);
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
