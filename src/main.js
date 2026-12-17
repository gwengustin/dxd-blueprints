import { BreathVoice } from "./ambience.js";
import { Bio, smooth } from "./biodata.js";
import { Companion } from "./companion.js";
import { Settings, mountSettings, particleListeners } from "./settings.js";
import { store } from "./store.js";
import { SYMPTOMS, EXERCISE_AFTER, EXERCISE_WARNING } from "./symptoms.js";
import { Particles, WORLD_PARTICLES, PARTICLE_STYLES, createParticles } from "./particles.js";
import { createFlight } from "./fireflies.js";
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
  // only in "Create your refuge" → A game (pickOnly), in place of the Hollow Knight cave: Quirrel's bench
  {
    id: "hkc",
    name: "Hollow Knight: City of Tears, with Quirrel",
    video: "v_s-zg1gLLk", // the recording also used (sound only) by the game page, tools/fetch-videos.sh
    focus: { x: 0.5, y: 0.5 },
    zoom: 1,
    thumb: "maxres1",
    sound: "cave",
    hidden: true,
    pickOnly: true,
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

/* Position of the 16:9 video (or of a picture of aspect ratio ar) in a W×H frame so that the focus point
 * lands on (cx, cy). It always covers the frame, keeping its shape (portrait, square or landscape), zoomed by f.z. */
function frameRect(W, H, cx, cy, f, ar = 16 / 9) {
  const vh = Math.max(H, W / ar) * f.z,
    vw = vh * ar;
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
  if (screen !== "screen-refuge") $("screen-refuge").classList.remove("calm-return");
  if (screen !== "screen-refuge" && screen !== "screen-breathe") {
    $("screen-breathe").classList.remove("stage");
    $("refuge-circle").classList.remove("staged");
  }
  $("back-btn").hidden = !backTo[screen];
  // settings (⚙ / D): only while breathing or calibrating
  let create = false;
  try {
    create = mode === "create"; // (mode is declared further down)
  } catch {}
  // the refuge home of Create your refuge: no back arrow (Gwen 17.12: a developer's one; the URL does it)
  if (create && screen === "screen-refuge") $("back-btn").hidden = true;
  // settings: while breathing or calibrating, and on the screens of "Create your refuge" (prototype 2)
  const gear =
    screen === "screen-breathe" ||
    screen === "screen-calibrate" ||
    (create && ["screen-refuge", "screen-define", "screen-settings"].includes(screen)) ||
    screen === "screen-games"; // v3 in game
  $("gear").hidden = !gear;
  $("quick").hidden = !gear;
  // v2: the settings panel leaves the phone (#phone clips it) so that on desktop it sits on the screen's right
  // (style.css); elsewhere it stays inside the phone
  let v2 = false;
  try {
    v2 =
      (create && ["screen-refuge", "screen-define", "screen-settings", "screen-calibrate"].includes(screen)) ||
      (screen === "screen-breathe" && origin === "create");
  } catch {} // (origin is declared further down)
  document.body.classList.toggle("v2", v2);
  const host = v2 ? document.body : $("phone");
  if (Settings.el && Settings.el.parentNode !== host) host.appendChild(Settings.el);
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
  // a picture refuge: its own framing and shape (usePicture)
  const pic = $("world-layer").classList.contains("pic") && picShown;
  const r = pic
    ? frameRect(W, H, c.x, c.y, pic.frame, arOf($("pic-layer")))
    : frameRect(W, H, c.x, c.y, framing(w));
  pan = Math.min(
    Math.min(-r.left, PAN_MAX * W),
    Math.max(Math.max(W - r.width - r.left, -PAN_MAX * W), pan),
  );
  r.left += pan;
  const ifr = pic ? $("pic-layer") : document.querySelector("#yt-wrap iframe, #yt-wrap video");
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
function drawVignette(edges, r0 = null) {
  const { x, y, d } = reveal;
  let outer = d * (0.45 + 0.85 * edges),
    inner = outer * (0.1 + 0.7 * edges);
  // Create your refuge: the opening follows the circle (r0 = its radius): small circle = dark all around it,
  // the clear area grows with the circle up to the whole screen
  if (r0 !== null) {
    inner = r0 * 1.05 + (d * 0.9 - r0 * 1.05) * edges;
    outer = inner + d * (0.2 + 0.5 * edges);
  }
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
function relayout() {
  layoutWorld();
  if ($("refuge-circle")?.classList.contains("start-look")) homeVignette($("refuge-circle"));
  previews.forEach((p) => p.layout());
  if (!running) {
    layoutTiles();
    layoutPreview();
  }
}
window.addEventListener("resize", relayout);
// the phone can change size without a window resize (v2 on a computer: the open settings push it to the left)
new ResizeObserver(relayout).observe($("phone"));

/* ---------- Respiration ---------- */
// fixed in code (no longer in the settings): 4 s in / 6 s out = 6 breaths/min
const inspS = 4,
  expS = 6;
const SOUND_OFFSET = 0; // s added to the automatic latency compensation (+ = sound earlier)
const ARC = { cx: 150, cy: 150, r: 115 };
const GAP = 0.2; // half-gap in radians (~11°)
// share of the circle for the inhale (4 s / 6 s → 40 %): the inhale arc is shorter
const inRatio = () => inspS / (inspS + expS);
// phi: angle from 6 o'clock, clockwise
const arcPt = (phi, r = ARC.r) => [
  ARC.cx - r * Math.sin(phi),
  ARC.cy + r * Math.cos(phi),
];
function arcPath(a, b, r = ARC.r) {
  const [x1, y1] = arcPt(a, r),
    [x2, y2] = arcPt(b, r);
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${b - a > Math.PI ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}
// "Guided breathing" on the refuge home: just inside the edge (clockwise, the letters stand outward of the
// path), starting where the exhale arc starts (~11 o'clock)
const LABEL_R = 102,
  CUE_R = 124; // "Breathe in / out" along the breathing screen's arcs (Create your refuge)
function drawArcs() {
  const m = 2 * Math.PI * inRatio();
  $("arc-in").setAttribute("d", arcPath(GAP, m - GAP));
  $("arc-out").setAttribute("d", arcPath(m + GAP, 2 * Math.PI - GAP));
  // the cues' paths: the same arcs just outside the edge (clockwise, the letters stand outwards)
  $("cue-in-path")?.setAttribute("d", arcPath(GAP, m - GAP, CUE_R));
  $("cue-out-path")?.setAttribute("d", arcPath(m + GAP, 2 * Math.PI - GAP, CUE_R));
  $("home-arc-in")?.setAttribute("d", arcPath(GAP, m - GAP));
  $("home-arc-out")?.setAttribute("d", arcPath(m + GAP, 2 * Math.PI - GAP));
  $("circle-label-path")?.setAttribute("d", arcPath(m + GAP, m + GAP + Math.PI, LABEL_R));
  $("cal-arc-in")?.setAttribute("d", arcPath(GAP, m - GAP));
  $("cal-arc-out")?.setAttribute("d", arcPath(m + GAP, 2 * Math.PI - GAP));
  $("set-arc-in")?.setAttribute("d", arcPath(GAP, m - GAP));
  $("set-arc-out")?.setAttribute("d", arcPath(m + GAP, 2 * Math.PI - GAP));
  $("pic-arc-in")?.setAttribute("d", arcPath(GAP, m - GAP));
  $("pic-arc-out")?.setAttribute("d", arcPath(m + GAP, 2 * Math.PI - GAP));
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
// the refuge's grey and blur on the picture / video only, not on the vignette over it: a blurred vignette lets
// the picture show through along the screen's edges (a glow on the sides, Gwen 17.12)
function setWorldFilter(f) {
  $("pic-layer").style.filter = f;
  $("yt-wrap").style.filter = f;
  $("world-layer").style.filter = "";
}
let lastLook = null; // Create your refuge: the session's last look, eased back to its start on "I feel good"
let picAtOnce = false; // a picture refuge (Create your refuge): shown from the first frame, as on the home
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
  const intro = picAtOnce ? 1 : smooth(VIDEO_DELAY, VIDEO_DELAY + 2, (now - sessionT0) / 1000);
  // Create your refuge: the refuge shows from the start, dim, in a small clear centre (grey and blurred by the
  // window's colour / sharpness), and the vignette opens as the window's channels grow (Gwen 17.12: not late)
  const create = origin === "create",
    wAvg = create ? (Bio.win.size + Bio.win.color + Bio.win.sharp) / 3 : 0;
  const world = (create ? Math.max(0.6, smooth(0.1, 0.5, stab), wAvg) : smooth(0.1, 0.5, stab)) * intro;
  // the vignette breathes with the guide: it opens on the inhale, closes on the exhale
  // (Create your refuge: the opening follows the circle's size, Bio.win.size, Gwen 17.12)
  const open = create ? Math.pow(Bio.win.size, 1.3) : smooth(0.1, 0.8, stab),
    fill =
      b.phase === "in"
        ? (1 - Math.cos(b.u * Math.PI)) / 2
        : (1 + Math.cos(b.u * Math.PI)) / 2;
  const edges = create
    ? Math.max(0, open + 0.08 * (fill - 0.5))
    : Math.max(0, open + VIGNETTE_BREATH * (fill - 0.5) * smooth(0, 0.15, open));
  drawVignette(edges, create ? $("guide").getBoundingClientRect().width / 2 : null);
  if (create) lastLook = { edges, world, color: Bio.win.color, sharp: Bio.win.sharp, size: Bio.win.size };
  // if calm drops, only the guide comes back to lead again; nothing is taken away
  const guideFade = 1 - 0.85 * smooth(0.35, 1, calm);
  $("world-layer").style.opacity = world;
  // Create your refuge: the breathing window (Bio.win, src/biodata.js) — circle size = breathing rate,
  // colour = coherence + RMSSD, sharpness = tonic EDA (paused by phasic peaks); each only grows
  if (origin === "create") {
    const wv = Bio.win;
    setWorldFilter(`saturate(${(0.15 + 0.85 * wv.color).toFixed(3)}) blur(${(WIN_BLUR * (1 - wv.sharp)).toFixed(2)}px)`);
    const sc = WIN_MIN + (1 - WIN_MIN) * wv.size;
    $("guide").style.transform = `translate(-50%, -50%) scale(${sc.toFixed(3)})`;
    $("guide").style.setProperty("--cue-k", (1 / sc).toFixed(3)); // the arcs' cues keep their size
  } else {
    setWorldFilter("");
    $("guide").style.transform = "";
  }
  // once calm has fully come back, the breathing circle goes away completely (it returns if calm drops)
  $("guide").style.opacity = guideFade * (1 - smooth(0.85, 0.95, calm));
  // the "Breathe in / out" text leaves for good once calm has come back (progress, not current calm)
  $("cue").style.opacity = guideFade * (1 - smooth(0.5, 0.9, stab));
  $("cue").dataset.phase = b.phase; // "in" / "out" cross-fade (style.css)
  // Create your refuge: the cues along the arcs instead (Gwen 17.12), the one not under way dimmed
  $("screen-breathe").classList.toggle("arc-cues", origin === "create");
  $("arc-cues").dataset.phase = b.phase;
  $("arc-cues").style.opacity = guideFade * (1 - smooth(0.5, 0.9, stab));
  // the guide sound also steps back as the refuge's music rises, so that the music is heard
  BreathVoice.update(
    breathAhead(now, BreathVoice.lead() + SOUND_OFFSET),
    guideFade * (1 - MUSIC_DUCK * (musicVol / 100)),
  );
  // Create your refuge: the brightness veil comes in over 4 s (it started at 45 % at once: a flash, Gwen 17.12)
  Companion.update(b, guideFade * (origin === "create" ? smooth(0, 4, (now - sessionT0) / 1000) : 1), $("dim"));
  Particles.update(dt, calm, stab, fill, true); // a session: many fast particles while tense

  // the music follows progress, but never rises faster than MUSIC_RISE (no sudden entry)
  musicVol = Math.min(
    100 * smooth(0.05, 0.9, stab),
    musicVol + MUSIC_RISE * dt,
  );
  const vol = Math.round(musicVol);
  if (picAudio)
    picAudio.volume = Math.min(1, Settings.muted ? 0 : (vol / 100) * Settings.musicVolume);
  if (ytPlayer && ytReady) {
    ytPlayer.setVolume(Settings.muted ? 0 : vol * Settings.musicVolume);
    if (ytSeg && ytSeg.end && ytPlayer.getCurrentTime() >= ytSeg.end)
      ytPlayer.seekTo(ytSeg.start, true);
  }

  const pct = (x) => Math.round(x * 100) + " %";
  Settings.readout(
    Bio.readout() +
      "\n\nOUTPUT" +
      Bio.row("Guide", `${(60 / pacer.cycle).toFixed(1)} /min`, `${pacer.dIn.toFixed(1)} s in / ${pacer.dOut.toFixed(1)} s out`) +
      Bio.row("Refuge", pct(world), "full at progress 0.5") +
      Bio.row("Music", vol + " %", "full at progress 0.9") +
      Bio.row("Guide shown", pct(guideFade), "15 % when calm = 1"),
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
// crisis: opened by the refuge home's check
function startSession(from, crisis = false) {
  const w = currentWorld();
  // Create your refuge with a picture + music instead of a video
  const pic = from === "create" && w.id === MINE.id ? savedPicture() : null;
  if (!pic && !ytInfoFor(w)) {
    alertField();
    return;
  }
  if (!pic && startLoading) return; // its video is still buffering (10 s at most)
  if (pic) usePicture(pic);
  else {
    usePicture(null);
    preloadWorld();
  }
  // the refuge starts hidden: no fade from the previous session's opacity
  const layer = $("world-layer");
  layer.style.transition = "none";
  // Create your refuge with a picture: it is already there, as the home showed it (no black)
  picAtOnce = !!pic && from === "create";
  layer.style.opacity = picAtOnce ? 0.6 : 0;
  void layer.offsetWidth;
  layer.style.transition = "";
  $("stop-btn").textContent = "I feel good"; // (Gwen 17.12: "Je me sens bien", always)
  origin = from; // before show(): it places the settings panel (v2)
  show("screen-breathe");
  pan = 0;
  layoutWorld();
  const now = performance.now();
  musicVol = 0;
  sessionT0 = lastFrame = now;
  Bio.start(now);
  resetPacer(now);
  // a preselected game: its own sound; one's own picture: the breathing sound chosen with it (wind by default)
  BreathVoice.start((w.id === MINE.id && !mineGame() && savedPicture()?.voice) || ((w.id === MINE.id && mineGame()) || w).sound);
  running = true;
  requestAnimationFrame(frame);
  startParticles();
  if (pic) playPicMusic();
  else playWorldVideo();
}
// particles over the refuge: the game's preset ("auto"), fireflies for any other video or picture; none if off.
// create: Create your refuge, where the particles picked under its picture win over the settings' style
// (they are what its picture screen showed)
function refugeParticles(create) {
  if (!Settings.particles) return null;
  let w = currentWorld();
  const mine = w?.id === MINE.id && create;
  // a picture refuge: exactly what its picture screen showed (also when no chip was tapped there)
  const chosen = mine && savedPicture() ? picParticles(savedPicture()) : null;
  if (w?.id === MINE.id) w = mineGame() || w; // Create your refuge with a preselected game: its particles
  const style = chosen || (Settings.particleStyle === "auto" ? WORLD_PARTICLES[w?.id] || "fireflies" : Settings.particleStyle);
  return style === "none" ? null : style;
}
function startParticles() {
  // Create your refuge: they come out of the guide's circle (its size follows the breathing window)
  Particles.start(
    $("particles"),
    refugeParticles(origin === "create"),
    origin === "create" ? circleOrigin($("particles"), () => $("guide")) : null,
    origin === "create", // from the staged home: the same particles go on
  );
}
particleListeners.push(() => {
  if (current === "screen-breathe" && running) startParticles();
  if (current === "screen-refuge") showHomeParticles();
});
// "Finish": the screen fades to black with the music and the guide sound, then back to the refuge choice
const FADE_OUT = 1.5; // s
let finishing = false;
$("stop-btn").addEventListener("click", () => {
  if (finishing) return;
  finishing = true;
  running = false;
  Bio.stop();
  BreathVoice.fadeOut(FADE_OUT);
  const black = $("fade-black"),
    toHome = origin === "create";
  if (toHome) $("screen-breathe").classList.add("leaving"); // Create your refuge: no black, the guide fades out
  else {
    black.style.transition = `opacity ${FADE_OUT}s linear`; // same linear ramp as the sound
    black.style.opacity = 1;
  }
  const veil0 = +$("dim").style.opacity || 0, // Create your refuge: the veil eases out with the rest
    from = ytPlayer && ytReady ? ytPlayer.getVolume() : 0,
    picFrom = picAudio ? picAudio.volume : 0,
    t0 = performance.now();
  const tick = setInterval(() => {
    const k = Math.min(1, (performance.now() - t0) / (FADE_OUT * 1000));
    if (ytPlayer && ytReady) ytPlayer.setVolume(Math.round(from * (1 - k)));
    if (picAudio) picAudio.volume = picFrom * (1 - k);
    // Create your refuge: the refuge eases back to how the session started, which is how the home shows it
    // (small circle, only its centre clear, grey and blurred): the home then follows on without a jump
    if (toHome && lastLook) {
      const e = 1 - k * k * (3 - 2 * k),
        L = lastLook,
        sc = WIN_MIN + (1 - WIN_MIN) * L.size * e;
      $("guide").style.transform = `translate(-50%, -50%) scale(${sc.toFixed(3)})`;
      drawVignette(L.edges * e, $("guide").getBoundingClientRect().width / 2);
      $("world-layer").style.opacity = 0.6 + (L.world - 0.6) * e;
      setWorldFilter(`saturate(${(0.15 + 0.85 * L.color * e).toFixed(3)}) blur(${(WIN_BLUR * (1 - L.sharp * e)).toFixed(2)}px)`);
    }
    if (toHome) $("dim").style.opacity = (veil0 * (1 - k)).toFixed(3);
    if (k < 1) return;
    clearInterval(tick);
    if (ytPlayer && ytReady) ytPlayer.pauseVideo();
    picAudio?.pause();
    if (!(toHome && savedPicture() && !playable(savedRefuge()))) Particles.stop(); // staged home: they go on
    BreathVoice.stop();
    Companion.stop($("dim"));
    if (toHome) {
      // back to the home without black: it opens as the exercise left it (small arcs, no labels), then the
      // circle grows back and the rest fades in (style.css: #screen-refuge.returning)
      const scr = $("screen-refuge");
      scr.classList.add("returning", "calm-return"); // calm-return: no screen fade-in (only its texts fade in)
      openRefugeHome("create");
      $("screen-breathe").classList.remove("leaving");
      requestAnimationFrame(() => requestAnimationFrame(() => scr.classList.remove("returning")));
    } else {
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
    g = WORLDS.filter((w) => !w.custom && !w.pickOnly && w.id !== "hks");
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
 * larger than the box, so YouTube's title and logo stay outside it (ar: a picture's shape) */
function fitCircle(box, el, f, ar) {
  const ph = $("phone"),
    c = circleCenter(),
    // circle diameter on that screen, at the guide's full size (not its current scale during a session)
    d = (($("guide").clientWidth || $("guide").getBoundingClientRect().width) * 2 * ARC.r) / 300,
    r = frameRect(ph.clientWidth, ph.clientHeight, c.x, c.y, f, ar),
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

/* Create your refuge: the saved refuge (big circle) and the symptoms to work on (small circles) */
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
// framing of a refuge: focus point (x, y) and zoom, the custom video's defaults if not set
const frameOf = (s) => ({
  x: s.x ?? 0.5,
  y: s.y ?? 0.5,
  z: s.z ?? MINE.zoom,
});
// the symptoms chosen, in the order they are trained (ids of SYMPTOMS)
const chosenSymptoms = () =>
  store.get("symptoms." + MINE.id, []).filter((id) => SYMPTOMS.some((s) => s.id === id));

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

/* Refuge home: the refuge in the big circle, the symptoms in the small ones around it.
 * Create: empty circle with a "+" → link, excerpt, framing, calibration; then the circle starts a session
 * (hold it to change the video) and the small "My symptoms" circle below chooses the symptoms to work on: one
 * small circle each, drifting over the page like a firefly, which opens its exercise over the refuge.
 * In game: the circle opens the game. */
let homePv = null;
/* A preview of the particles outside a session (picture screen, refuge home): the breathing screen's layer,
 * following the homes' slow breath (4 s in / 6 s out, as their vignette), at the start of a session
 * (no calm, no progress yet). style null: no particles. */
// the circle particles come out of, in a canvas's px: centre and radius of el()'s box (its drawn circle: r 115/300)
function circleOrigin(cv, el, k = 115 / 300) {
  return () => {
    const c = cv.getBoundingClientRect(),
      r = el().getBoundingClientRect();
    // gaps: where the arcs open (6 o'clock and between inhale and exhale), angles from 6 o'clock clockwise
    return {
      x: r.left + r.width / 2 - c.left,
      y: r.top + r.height / 2 - c.top,
      r: r.width * k,
      gaps: [0, 2 * Math.PI * inRatio()],
      half: GAP,
    };
  };
}
function fxPreview(id, opts = {}) {
  const fx = opts.fx || createParticles();
  let style = null,
    raf = 0;
  // keep: shared particles (the breathing screen's): only this loop stops, they stay on screen
  const stop = () => {
    cancelAnimationFrame(raf);
    raf = 0;
    style = null;
    if (!opts.keep) fx.stop();
  };
  return {
    stop,
    show(s) {
      if (!s) return stop();
      if (s === style && raf) return;
      const cv = $(id);
      style = s;
      fx.start(cv, s, opts.origin?.(cv) || null, !!opts.keep);
      if (raf) return;
      let last = performance.now();
      const t0 = last;
      const tick = (now) => {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        if (cv.width !== cv.clientWidth || cv.height !== cv.clientHeight) fx.start(cv, style, opts.origin?.(cv) || null); // resized
        const t = ((now - t0) / 1000) % 10,
          fill = t < 4 ? 0.5 - 0.5 * Math.cos((Math.PI * t) / 4) : 0.5 + 0.5 * Math.cos((Math.PI * (t - 4)) / 6);
        // the refuge home: the biodata rules as in a session (opts.state: 0 = tense → 1 = calm)
        const st = opts.state?.();
        if (st == null) fx.update(dt, 0, 0, fill);
        else fx.update(dt, st, st, fill, true, opts.boost || 1);
        opts.onTick?.(st);
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    },
  };
}
/* The refuge home follows the biodata too, with the breathing screen's rules: circle size, colour, sharpness and
 * particles from the person's state (Bio.state, 0 = tense → 1 = calm), read during the opening check and kept
 * after it (no data yet, or back from a session: calm). Same ranges as the session (WIN_MIN, WIN_BLUR). */
let homeState = 1;
const homeFx = fxPreview("home-fx", {
  // out of the home circle's arcs, as on the breathing screen
  origin: (cv) => circleOrigin(cv, () => $("refuge-circle").querySelector(".home-arcs")),
  state: () => {
    if (mode !== "create") return null;
    // manual slider: followed live on the home (the other sources: the opening check's reading)
    if (Bio.src === "manual") homeState += (Bio.state - homeState) * 0.08;
    return homeLevel(homeState);
  },
  onTick: (st) => applyHomeState(st),
});
/* Bio.state is an absolute score (panic peak ≈ 0.23, calm ≈ 0.8+): stretched so that a crisis shows fully
 * tense on the home (grey, blurred, heavy particles) and calm fully clear */
const homeLevel = (st) => smooth(HOME_TENSE, HOME_CALM, st);
const HOME_TENSE = 0.3,
  HOME_CALM = 0.8;
/* The home's vignette = the breathing screen's first one (drawVignette at edges 0, around the circle at its
 * starting size): its stops in px, as CSS variables for #refuge-circle.start-look::after (style.css) */
function homeVignette(circle) {
  const arcs = circle.querySelector(".home-arcs").getBoundingClientRect(),
    ph = $("phone").getBoundingClientRect(),
    cx = arcs.left + arcs.width / 2 - ph.left,
    cy = arcs.top + arcs.height / 2 - ph.top,
    d = Math.hypot(Math.max(cx, ph.width - cx), Math.max(cy, ph.height - cy)),
    inner = (arcs.width / 2) * 1.05,
    outer = inner + d * 0.2;
  for (const k of [0, 25, 50, 75, 100]) circle.style.setProperty("--v" + k, (inner + ((outer - inner) * k) / 100).toFixed(1) + "px");
}
function applyHomeState(st) {
  const circle = $("refuge-circle"),
    pv = circle.querySelector(".pv");
  if (st == null || !isFinite(st) || circle.classList.contains("empty")) {
    circle.style.removeProperty("--home-scale");
    pv.style.filter = "";
    return;
  }
  // (the circle keeps its size on the home: Gwen 17.12; only the session's circle follows the breathing)
  // the start of the exercise exactly (grey, blurred, as the breathing screen's first frame), whatever the state
  // (the particles still show it); and the same dark vignette around the circle (homeVignette)
  // (style.css: #refuge-circle.start-look .pv; set there so that it does not depend on the particles' loop)
  pv.style.filter = "";
  homeVignette(circle);
}
function openRefugeHome(m, game) {
  const from = current;
  mode = m;
  if (m === "game") gameId = game;
  setRoute(m === "game" ? "game/" + game : "create");
  show("screen-refuge");
  homePv?.destroy();
  homePv = null;
  const circle = $("refuge-circle"),
    refuge = m === "create" ? playable(savedRefuge()) : null,
    pic = m === "create" && !refuge ? savedPicture() : null;
  circle.querySelector(".pv").innerHTML = "";
  circle.classList.toggle("empty", m === "create" && !refuge && !pic);
  // no refuge yet: the label invites to define it
  circle.querySelector(".circle-label textPath").textContent =
    m === "create" && !refuge && !pic ? "Define virtual refuge" : "Guided breathing";
  circle.classList.toggle("can-change", m === "create" && !!(refuge || pic));
  // the home looks like the start of the exercise (Gwen 17.12): small circle, only its centre clear, grey and
  // blurred; starting the exercise then only hides the buttons (style.css: #refuge-circle.start-look)
  circle.classList.toggle("start-look", m === "create" && !!(refuge || pic));
  requestAnimationFrame(() => homeVignette(circle));
  setStage(m === "create" && pic && !refuge ? pic : null);
  // no refuge yet: "Define virtual refuge" in the middle, as "Start breathing" (no "+", no label on the edge)
  circle.classList.toggle("define-look", m === "create" && !refuge && !pic);
  circle.querySelector(".start-text").innerHTML = refuge || pic ? "Start<br />breathing" : "Define<br />virtual refuge";
  circle.setAttribute(
    "aria-label",
    m === "game"
      ? "Play"
      : refuge || pic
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
  } else if (pic) {
    homePv = picturePreview(circle, pic);
    circle.querySelector(".yt-cover").classList.add("off"); // shown at once: the home's vignette and breathing apply
    worldId = MINE.id;
    preloadWorld(); // (no video: nothing to wait for)
  }
  circle.classList.toggle("pic", !!pic); // nothing to load: no loader during the check
  setStartLoading(startLoading);
  showHomeParticles();
  renderMoments(m, refuge || pic);
  // like the in-game refuge: opening it from the landing first reads the biodata (loading);
  // calm → the rest of the interface appears, crisis → straight into a breathing session
  // the home always reads the biodata live (from the landing, back from a session, after a change of refuge);
  // the symptoms' circles arrive a little later only when coming from the landing
  if (m === "create" && (refuge || pic)) homeCheck(from === "screen-home");
}
/* Opening the refuge home: no waiting screen, the home shows at once and follows the biodata read live
 * (homeState: circle size, colour, sharpness, particles); only the symptoms' circles arrive a little later
 * (style.css: #screen-refuge.symptoms-later). The reading stops when the home is left. */
const SYMPTOMS_LATER_S = 2.5;
let homeChecking = null,
  symptomsLater = null;
function homeCheck(later = true) {
  clearInterval(homeChecking);
  clearTimeout(symptomsLater);
  const scr = $("screen-refuge");
  if (later) {
    scr.classList.add("symptoms-later");
    symptomsLater = setTimeout(() => scr.classList.remove("symptoms-later"), SYMPTOMS_LATER_S * 1000);
  }
  Bio.start(performance.now(), true); // a launch reading (no session)
  homeState = 1;
  let first = true;
  homeChecking = setInterval(() => {
    if (current !== "screen-refuge") return endHomeCheck(); // left meanwhile
    Bio.step(0.2);
    const st = Bio.state;
    if (st === null) return;
    homeState = first ? st : homeState + (st - homeState) * 0.15; // first reading at once, then smoothed
    first = false;
  }, 200);
}
function endHomeCheck() {
  clearInterval(homeChecking);
  homeChecking = null;
  clearTimeout(symptomsLater);
  $("screen-refuge").classList.remove("symptoms-later", "checking");
  document.body.classList.remove("home-checking");
  Bio.stop();
}
// the refuge's particles on its home too (Create your refuge), as they will be on the breathing screen
function showHomeParticles() {
  const style = mode === "create" && !$("refuge-circle").classList.contains("empty") ? refugeParticles(true) : null,
    staged = $("screen-breathe").classList.contains("stage");
  homeFx.show(staged ? null : style);
  if (staged) stageFx.show(style);
  else stageFx.stop();
}
// the staged home (a picture refuge): the breathing screen's own particles, going on into the session and back
const stageFx = fxPreview("particles", {
  fx: Particles,
  keep: true,
  origin: (cv) => circleOrigin(cv, () => $("guide")),
  state: () => homeLevel(homeState),
});
/* Create your refuge with a picture (Gwen 17.12): the home is drawn by the breathing screen itself, as its
 * first frame (stage): the same picture, vignette, circle and particles, under the home's texts and buttons.
 * Starting and ending a session then only fade texts and buttons out and in; nothing else moves. */
function setStage(pic) {
  const scr = $("screen-breathe");
  scr.classList.toggle("stage", !!pic);
  $("refuge-circle").classList.toggle("staged", !!pic);
  if (!pic) return;
  usePicture(pic);
  layoutWorld();
  const layer = $("world-layer");
  layer.style.transition = "none";
  layer.style.opacity = 0.6;
  void layer.offsetWidth;
  layer.style.transition = "";
  setWorldFilter(`saturate(0.15) blur(${WIN_BLUR}px)`);
  $("guide").style.transform = `translate(-50%, -50%) scale(${WIN_MIN})`;
  $("guide").style.setProperty("--cue-k", (1 / WIN_MIN).toFixed(3));
  $("guide").style.opacity = 1;
  drawVignette(0, $("guide").getBoundingClientRect().width / 2);
}
onLeave["screen-refuge"] = () => {
  endHomeCheck(); // before a session starts its own reading
  homePv?.destroy();
  homePv = null;
  homeFx.stop();
  flight.stop();
  clearTimeout(entering);
  entering = null;
  $("screen-refuge").classList.remove("entering");
  document.body.classList.remove("home-entering");
  closeExercise();
};
/* From the refuge home to the exercise, without a cut: the dimming around the circle darkens to black and its
 * clear centre closes, the rest of the interface fades out, only the arcs stay (they become the guide), then
 * the breathing screen starts from black (style.css: #screen-refuge.entering) */
const ENTER_S = 1.6,
  ENTER_LOOK_S = 0.8;
const startLook = () => $("refuge-circle").classList.contains("start-look");
let entering = null;
function enterSession(crisis = false) {
  if (entering) return;
  // video still buffering or missing: no transition, startSession waits or shows its hint
  if (startLoading || (!ytInfoFor(currentWorld()) && !savedPicture())) return startSession("create", crisis);
  const scr = $("screen-refuge");
  // the home already looks like the exercise's start: only the buttons and labels fade out, quickly
  scr.style.setProperty("--enter", (startLook() ? ENTER_LOOK_S : ENTER_S) + "s");
  scr.classList.add("entering");
  document.body.classList.add("home-entering");
  entering = setTimeout(() => {
    entering = null;
    if (current === "screen-refuge") startSession("create", crisis);
  }, (startLook() ? ENTER_LOOK_S : ENTER_S) * 1000);
}
backTo["screen-refuge"] = () => (inExercise() ? closeExercise() : mode === "game" ? openGames() : openLanding());

// a small circle's caption: its words curved along the inside of the edge, centred at 12 o'clock, or at
// 6 o'clock (low), still upright (the letters then stand inward of the path, so it runs closer to the edge)
const smallCaption = (key, words, low = false) => `<svg class="caption" viewBox="0 0 100 100" aria-hidden="true">
      <path id="sym-path-${key}" d="${low ? "M 9 50 A 41 41 0 0 0 91 50" : "M 15 50 A 35 35 0 0 1 85 50"}" fill="none" />
      <text><textPath href="#sym-path-${key}" startOffset="50%" text-anchor="middle">${words}</textPath></text>
    </svg>`;
const flight = createFlight(); // the symptoms' circles drift like fireflies (src/fireflies.js)
// what the flying circles keep away from, in #moments px: the big circle with its arcs and labels, the
// "My symptoms" circle (it drifts a little: a margin) and the buttons at the top; split: the big circle's centre
function flightObstacles() {
  const b = $("moments").getBoundingClientRect(),
    circle = (el, k = 1, m = 0) => {
      const r = el.getBoundingClientRect();
      return { x: (r.left + r.right) / 2 - b.left, y: (r.top + r.bottom) / 2 - b.top, r: (r.width / 2) * k + m };
    },
    big = circle($("refuge-circle"), 300 / 230), // the arcs and "Change refuge" go out to r 150 of 115
    circles = [big],
    add = $("moments").querySelector(".small-circle.add");
  if (add) circles.push(circle(add, 1, 8));
  const rects = ["back-btn", "gear", "quick", "reset-proto"]
    .map((id) => $(id))
    .filter((el) => el && !el.hidden && el.offsetParent)
    .map((el) => {
      const r = el.getBoundingClientRect();
      return { l: r.left - b.left, t: r.top - b.top, r: r.right - b.left, b: r.bottom - b.top };
    });
  return { w: b.width, h: b.height, split: big.y, circles, rects };
}
function renderMoments(m, refuge) {
  const box = $("moments");
  flight.stop();
  box.innerHTML = "";
  // Create your refuge: the refuge at the top, the symptoms at the bottom (no circles around the visual)
  const ui = m === "create" && !!refuge;
  $("home-refuge").hidden = !ui;
  $("home-face").hidden = !ui;
  if (ui) {
    const pic = savedPicture();
    $("home-refuge").querySelector(".ph").innerHTML = pic ? `<img alt="" src="${pic.img}">` : "";
  }
  if (m === "create") return; // symptoms come once the refuge is set, in their own section
  const list = m === "create" ? chosenSymptoms() : [];
  // "My symptoms" (its caption at the bottom), on the arc under the big circle, drifting a little around its
  // place: chooses the symptoms (and changes them)
  const add = document.createElement("button");
  add.className = "small-circle add";
  add.style.setProperty("--slot", 0);
  add.setAttribute("aria-label", "My symptoms");
  add.innerHTML = smallCaption("add", "My symptoms", true);
  if (m === "game")
    add.disabled = true; // in game: shown, not clickable yet
  else add.addEventListener("click", () => openSymptoms());
  box.appendChild(add);
  // one small circle per symptom (its name curved along the inside of the edge): opens its exercise.
  // Half of them above the big circle, half under it; their names at the top or at the bottom of the circle,
  // in turn within each half
  const flies = list.map((id, i) => {
    const sy = SYMPTOMS.find((s) => s.id === id),
      el = document.createElement("button");
    el.className = "small-circle filled symptom";
    el.dataset.zone = i % 2 ? "bottom" : "top";
    el.setAttribute("aria-label", sy.name);
    el.innerHTML = smallCaption(i, sy.short, i % 4 === 1 || i % 4 === 2);
    el.addEventListener("click", () => openExercise(id));
    box.appendChild(el);
    return el;
  });
  flight.start(box, flies, flightObstacles);
}

/* The symptoms to work on (the same list as the game page): as many as wanted, tapped again to take one out */
let symptomDraft = [],
  symptomsTutorial = false; // chosen during the tutorial (then "Next"), or changed later (then "Save")
function openSymptoms(tutorial = false) {
  symptomsTutorial = tutorial === true;
  symptomDraft = chosenSymptoms();
  $("symptoms-save").textContent = symptomsTutorial ? "Next" : "Save";
  $("symptoms-hint").textContent = ""; // one instruction only: the question says it all
  $("symptoms-warning").textContent = EXERCISE_WARNING;
  renderSymptoms();
  show("screen-symptoms");
}
function renderSymptoms() {
  const list = $("symptom-list");
  list.innerHTML = "";
  for (const sy of SYMPTOMS) {
    const i = symptomDraft.indexOf(sy.id),
      b = document.createElement("button");
    b.className = "row-btn symptom" + (i < 0 ? " off" : "");
    b.innerHTML = `<span class="badge"></span><span class="k">${sy.name}</span>`;
    b.addEventListener("click", () => {
      if (i < 0) symptomDraft.push(sy.id);
      else symptomDraft.splice(i, 1);
      renderSymptoms();
    });
    list.appendChild(b);
  }
}
backTo["screen-symptoms"] = () => (symptomsTutorial ? openSource() : openFace());
$("symptoms-save").addEventListener("click", () => {
  store.set("symptoms." + MINE.id, symptomDraft.slice());
  if (symptomsTutorial) afterSymptoms();
  else openFace(); // changed from the symptoms' section: back there
});
/* The symptoms' section: the chosen symptoms, each opening its exercise over the refuge, and their change */
function openFace() {
  show("screen-face");
  const list = $("face-list"),
    ids = chosenSymptoms();
  list.innerHTML = ids.length ? "" : '<p class="sub">No symptoms chosen yet.</p>';
  for (const id of ids) {
    const sy = SYMPTOMS.find((s) => s.id === id),
      b = document.createElement("button");
    b.className = "row-btn";
    b.innerHTML = `<span class="k">${sy.name}</span><span class="v">${sy.exercise.title}</span><span class="chev">›</span>`;
    b.addEventListener("click", () => {
      openRefugeHome("create");
      openExercise(id);
    });
    list.appendChild(b);
  }
}
backTo["screen-face"] = () => openRefugeHome("create");
$("face-change").addEventListener("click", () => openSymptoms());
$("home-face").addEventListener("click", openFace);
$("home-refuge").addEventListener("click", () => openDefine());
// tutorial: after the symptoms, how the exercise works and its goal, then the calibration, then the exercise
function afterSymptoms() {
  show("screen-explain");
}
backTo["screen-explain"] = () => openSymptoms(true);
$("explain-next").addEventListener("click", () => openCalibration());

/* A symptom's exercise, read over the refuge: the rest of the home fades out and the refuge shows in full,
 * softly dimmed under the text; "Breathe" then starts the guided breathing in that refuge */
function openExercise(id) {
  const sy = SYMPTOMS.find((s) => s.id === id);
  $("ex-symptom").textContent = sy.name;
  $("ex-title").textContent = sy.exercise.title;
  $("ex-text").textContent = sy.exercise.text;
  $("ex-after").textContent = EXERCISE_AFTER;
  $("ex-warning").textContent = EXERCISE_WARNING;
  $("exercise").hidden = false;
  void $("exercise").offsetWidth; // fades in
  $("screen-refuge").classList.add("exercise");
}
function closeExercise() {
  $("screen-refuge").classList.remove("exercise");
  $("exercise").hidden = true;
}
const inExercise = () => $("screen-refuge").classList.contains("exercise");
$("ex-breathe").addEventListener("click", () => enterSession());

// big circle: a tap opens (game), starts a session or adds the refuge; holding it changes the refuge
{
  const circle = $("refuge-circle");
  let hold = null,
    held = false;
  circle.addEventListener("pointerdown", () => {
    held = false;
    clearTimeout(hold);
    if (mode === "create" && hasRefuge())
      hold = setTimeout(() => {
        held = true;
        openDefine();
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
    if (hasRefuge()) enterSession();
    else openDefine();
  });
  circle.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      circle.click();
    }
  });
  // "Change refuge" along the edge: the same as holding the circle, without starting a session
  const change = $("change-refuge");
  change.addEventListener("pointerdown", (e) => e.stopPropagation());
  change.addEventListener("click", (e) => {
    e.stopPropagation();
    openDefine("refuge");
  });
  change.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      e.stopPropagation();
      openDefine("refuge");
    }
  });
}

/* Link of the refuge's video */
let draft = null; // { url, start, end, x, y, z }, saved on "Save"
// the refuge: first a video or a picture + music (screen-source), then its link
function openDefine() {
  openSource();
}
function openDefineLink() {
  const cur = savedRefuge();
  draft = {
    url: cur?.url || "",
    start: cur?.start ?? null,
    end: cur?.end ?? null,
    ...frameOf(cur || {}),
  };
  $("define-q").textContent = "What is your virtual refuge?";
  $("define-url").value = draft.url;
  $("define-err").textContent = "";
  show("screen-define");
}
backTo["screen-define"] = openSource;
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
 * The video follows the finger; the focus point is kept where the video can still move (no dead zone).
 * The same for a picture refuge (its own shape, ar). */
const ZOOM_MIN = 1,
  ZOOM_MAX = 3;
// size of the video (or picture) on the breathing screen at zoom z, and the circle's centre there
function sessionVideo(z, ar = 16 / 9) {
  const ph = $("phone"),
    W = ph.clientWidth,
    H = ph.clientHeight,
    vh = Math.max(H, W / ar) * z;
  return { W, H, vw: vh * ar, vh, c: circleCenter() };
}
function clampFrame(f, ar) {
  f.z = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, f.z));
  const { W, H, vw, vh, c } = sessionVideo(f.z, ar);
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
/* t: { active(), get() → framing, apply(f), ar() → shape, circle (its preview), skip (controls' selector),
 * onTap() (optional: a tap on the circle, with no move) } */
function framingGestures(scr, t) {
  const pts = new Map(); // pointers down: id → position
  let g0 = null, // gesture start: framing, middle of the fingers, distance between them
    p0 = null, // first finger's start, to tell a tap from a drag
    moved = false,
    onCircle = false;
  const mid = (p) => ({
    x: p.reduce((a, q) => a + q.x, 0) / p.length,
    y: p.reduce((a, q) => a + q.y, 0) / p.length,
  });
  const dist = (p) =>
    p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0;
  const begin = () => {
    const p = [...pts.values()];
    g0 = { f: { ...t.get() }, m: mid(p), d: dist(p) };
  };
  scr.addEventListener("pointerdown", (e) => {
    if (e.target.closest(t.skip) || !(t.active() || t.onTap)) return;
    try {
      scr.setPointerCapture(e.pointerId); // keeps following the finger past the screen's edge
    } catch {}
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 1) {
      p0 = { x: e.clientX, y: e.clientY };
      moved = false;
      onCircle = t.circle.contains(e.target);
    } else moved = true;
    if (t.active()) begin(); // a finger added: the gesture starts again from here
  });
  scr.addEventListener("pointermove", (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (Math.hypot(e.clientX - p0.x, e.clientY - p0.y) > 8) moved = true;
    if (!t.active() || !g0) return;
    const p = [...pts.values()],
      m = mid(p),
      f = { ...g0.f };
    if (p.length > 1 && g0.d) f.z = g0.f.z * (dist(p) / g0.d);
    f.z = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, f.z));
    // the circle on this screen may be smaller than on the breathing screen: finger px → video px there
    const k =
        t.circle.clientWidth /
        (($("guide").getBoundingClientRect().width * 2 * ARC.r) / 300),
      { vw, vh } = sessionVideo(f.z, t.ar());
    f.x -= (m.x - g0.m.x) / k / vw;
    f.y -= (m.y - g0.m.y) / k / vh;
    t.apply(f);
  });
  const up = (e) => {
    if (!pts.delete(e.pointerId)) return;
    if (pts.size) {
      if (t.active()) begin(); // one finger left: it goes on moving from where the video is
    } else {
      g0 = null;
      if (e.type === "pointerup" && !moved && onCircle) t.onTap?.();
    }
  };
  scr.addEventListener("pointerup", up);
  scr.addEventListener("pointercancel", up);
  scr.addEventListener(
    "wheel",
    (e) => {
      if (!t.active()) return;
      e.preventDefault();
      const f = t.get();
      t.apply({ ...f, z: f.z * Math.exp(-e.deltaY * 0.0015) });
    },
    { passive: false },
  );
}
framingGestures($("screen-settings"), {
  active: () => !!setPv,
  get: () => ({ x: draft.x, y: draft.y, z: draft.z }),
  apply: applyFrame,
  ar: () => 16 / 9,
  circle: $("set-circle"),
  skip: "#set-controls, #back-btn",
});
$("set-save").addEventListener("click", () => {
  const { url, start, end, x, y, z } = draft;
  store.set("yt." + MINE.id, url);
  store.set("seg." + MINE.id, end == null ? { start } : { start, end });
  store.set("frame." + MINE.id, { x, y, z });
  localStorage.removeItem("breather.pic." + MINE.id); // a video refuge replaces a picture one
  localStorage.removeItem("breather.game." + MINE.id); // …and a preselected game
  openCalibration();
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
  const c = { t0: performance.now(), samples: [], ending: false },
    refuge = playable(savedRefuge()),
    pic = !refuge && savedPicture();
  // a picture refuge (a game's place or your own): the picture, and its music softly
  if (pic) {
    const pv = $("screen-calibrate").querySelector(".pv");
    pv.innerHTML = `<img class="pic" alt="" src="${pic.img}">`;
    $("screen-calibrate").querySelector(".yt-cover")?.classList.add("off");
    playPicMusic();
    c.p = {
      ready: true,
      player: null,
      destroy: () => {
        pv.innerHTML = "";
        picAudio?.pause();
        picAudio = null;
      },
    };
    c.timer = setInterval(() => calTick(c), 200);
    cal = c;
    calCircle(c);
    return;
  }
  c.p = circlePlayer(
    $("screen-calibrate"),
    refuge,
    (p) => {
      p.player.unMute();
      p.player.setVolume(0);
    },
    fitImage,
    800, // calibration: the picture comes in quickly (no long black at the start)
  ); // in full, like the breathing screen
  c.timer = setInterval(() => calTick(c), 200);
  cal = c;
  calCircle(c);
}
/* Calibration: the breathing circle at its starting size, its ball following the person's own breathing
 * (Bio.breathNow: measured with SimData, the simulation's pace otherwise); no guide, nothing to follow */
function calCircle(c) {
  const m = 2 * Math.PI * inRatio(),
    tick = () => {
      if (cal !== c) return;
      const b = Bio.breathNow(),
        phi = b.phase === "in" ? GAP + b.u * (m - 2 * GAP) : m + GAP + b.u * (2 * Math.PI - m - 2 * GAP),
        [x, y] = arcPt(phi);
      $("cal-ball").setAttribute("cx", x.toFixed(2));
      $("cal-ball").setAttribute("cy", y.toFixed(2));
      requestAnimationFrame(tick);
    };
  requestAnimationFrame(tick);
}
function calTick(c) {
  const t = (performance.now() - c.t0) / 1000,
    k = Math.min(1, t / Settings.calibS);
  $("cal-bar").firstElementChild.style.width = (k * 100).toFixed(1) + "%";
  if (picAudio && !c.p.player && !c.ending)
    picAudio.volume = Settings.muted ? 0 : (CAL_VOL / 100) * Settings.musicVolume * Math.min(1, t / CAL_RISE);
  if (c.p.ready && c.p.player && !c.ending)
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
  const from = c.p.ready && c.p.player ? c.p.player.getVolume() : 0,
    picFrom = picAudio ? picAudio.volume : 0,
    t0 = performance.now();
  const fade = setInterval(() => {
    const k = Math.min(1, (performance.now() - t0) / (FADE_OUT * 1000));
    if (cal !== c) return clearInterval(fade); // left meanwhile
    if (c.p.ready && c.p.player) c.p.player.setVolume(Math.round(from * (1 - k)));
    if (picAudio && !c.p.player) picAudio.volume = picFrom * (1 - k);
    if (k < 1) return;
    clearInterval(fade);
    // the tutorial's calibration: then straight into the first exercise, through the refuge home
    if (!tutorialDone()) {
      endTutorial();
      setTimeout(() => current === "screen-refuge" && enterSession(), 900);
    } else openRefugeHome("create");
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

/* ---------- Create your refuge: a picture + music instead of a video ----------
 * Presentation version: the picture (from the phone) and a music file from the phone really work;
 * the streaming services (Spotify, Apple Music…) are mock-ups: "Connect" only pretends, and their
 * playlists are examples (nothing plays from them yet). Saved as { img (data URL), sound, frame } in pic.<id>,
 * frame: the picture's framing, as a video's (focus point x, y at the circle's centre, zoom z). */
const savedPicture = () => store.get("pic." + MINE.id, null);
// framing of a picture: the whole picture by default (a picture saved before framing existed has none)
const picFrame = (pic) => ({ x: 0.5, y: 0.5, z: 1, ...pic?.frame });
// shape of a loaded picture (width / height)
const arOf = (img) => img.naturalWidth / img.naturalHeight || 16 / 9;
// a picture in a circle (refuge home, framing screen), placed as the breathing screen's circle will show it
function picturePreview(box, pic) {
  const pv = box.querySelector(".pv");
  pv.innerHTML = '<img class="pic" alt="">';
  const img = pv.firstChild;
  const p = {
    pic,
    layout: () => img.naturalWidth && fitCircle(box, img, picFrame(p.pic), arOf(img)),
    destroy: () => {
      previews.delete(p);
      pv.innerHTML = "";
    },
  };
  img.onload = p.layout;
  img.src = pic.img;
  previews.add(p);
  return p;
}
const hasRefuge = () => !!(savedRefuge() || savedPicture());
// music of a picture refuge: a file chosen on the phone (kept only until the page reloads)
let picFileUrl = null,
  picAudio = null,
  picShown = null; // the breathing screen's picture: { frame } (layoutWorld)
function usePicture(pic) {
  const layer = $("world-layer");
  layer.classList.toggle("pic", !!pic);
  picShown = pic && { frame: picFrame(pic) };
  if (!pic) return;
  $("pic-layer").onload = layoutWorld; // its shape is known once loaded
  $("pic-layer").src = pic.img;
  // a video refuge's player may still be loaded: it must not play under the picture
  if (ytPlayer) {
    ytPlayer.destroy();
    ytPlayer = null;
    ytReady = false;
    ytKey = null;
    $("yt-wrap").innerHTML = '<div id="yt"></div>';
  }
}
function playPicMusic() {
  picAudio?.pause();
  picAudio = null;
  const s = savedPicture()?.sound;
  // a file from the phone, or the demo's City of Tears (mock streaming); other streaming picks: no sound
  const url = s?.service === "file" ? picFileUrl : s?.url;
  if (!url) return;
  picAudio = new Audio(url);
  picAudio.loop = true;
  picAudio.volume = 0; // rises with calm (step)
  picAudio.play().catch(() => {});
}

/* The refuge choice (Gwen 17.12): one screen of circles. An existing refuge = a game's place, chosen in one tap,
 * with no settings (its own music, its particles); "Your own" = a picture + music (picture screen).
 * The video option is gone (a video refuge saved before still plays). */
function openSource() {
  show("screen-source");
  const box = $("refuge-pick"),
    cur = savedPicture(),
    curGame = cur?.game || null;
  box.innerHTML = "";
  const add = (cls, img, name, sel, onClick) => {
    const b = document.createElement("button");
    b.className = "rp " + cls + (sel ? " selected" : "");
    b.innerHTML = `<span class="ph">${img ? `<img alt="" src="${img}">` : ""}</span><span class="name">${name}</span>`;
    if (sel) b.setAttribute("aria-current", "true");
    b.addEventListener("click", onClick);
    box.appendChild(b);
  };
  // your own first (Gwen 17.12): its picture in the circle once there is one, a "+" otherwise
  const own = cur && !cur.game ? cur : null;
  add("own", own?.img || null, own ? "Your own" : "Create your own", !!own, () => {
    picDraft = {
      img: own?.img || null,
      sound: own?.sound || null,
      frame: own ? picFrame(own) : null,
      particles: own?.particles ?? null,
      voice: own?.voice ?? null,
      game: null,
    };
    openPicture();
  });
  for (const w of WORLDS) {
    if ((w.hidden && !w.pickOnly) || w.custom || w.id === "hk") continue; // City of Tears replaces the cave here
    add("game", gamePhoto(w), w.name.replace(/^Hollow Knight: /, "Hollow Knight<br>").replace(", with Quirrel", ""), curGame === w.id, () => pickGame(w));
  }
}
// an existing refuge: saved at once, nothing to set (its music: the game's own recording; its particles: its preset)
function pickGame(w) {
  store.set("pic." + MINE.id, {
    img: gamePhoto(w),
    sound: gameMusic(w),
    frame: null,
    particles: WORLD_PARTICLES[w.id] || "fireflies",
    game: w.id,
  });
  for (const k of ["yt.", "seg.", "frame."]) localStorage.removeItem("breather." + k + MINE.id);
  store.set("game." + MINE.id, w.id);
  afterRefuge();
}
/* The first time (a one-time tutorial, Gwen 17.12): refuge → symptoms → … ; later, back to the refuge home.
 * tutorial.mine is set once the tutorial is over (cleared by Reset) */
const tutorialDone = () => !!store.get("tutorial." + MINE.id, false);
function afterRefuge() {
  if (tutorialDone()) openRefugeHome("create");
  else openSymptoms(true);
}
function endTutorial() {
  store.set("tutorial." + MINE.id, true);
  openRefugeHome("create");
}
backTo["screen-source"] = () => openRefugeHome("create");
/* A preselected game: the refuge is that game's video (excerpt, framing), its guide sound and particles */
const mineGame = () => WORLDS.find((w) => w.id === store.get("game." + MINE.id, null) && !w.custom) || null;
const PARTICLE_NAMES = { orbs: "glowing orbs", rain: "rain", leaves: "flying leaves", sparks: "fire sparks", snow: "snow", bubbles: "plankton bubbles", fireflies: "fireflies" };
function openGamePick() {
  show("screen-gamepick");
  const box = $("gamepick");
  box.innerHTML = "";
  for (const w of WORLDS) {
    if ((w.hidden && !w.pickOnly) || w.custom || w.id === "hk") continue; // City of Tears replaces the cave here
    const b = document.createElement("button");
    // the selected game: as saved (its particles, framing and music may have been changed)
    const saved = mineGame()?.id === w.id && savedPicture()?.game === w.id ? savedPicture() : null;
    const parts = saved ? picParticles(saved) : WORLD_PARTICLES[w.id] || "fireflies";
    b.className = "gp" + (mineGame()?.id === w.id ? " selected" : "");
    b.innerHTML = `<img alt="" src="${gamePhoto(w)}"><span class="name">${w.name}<small>${parts === "none" ? "no particles" : PARTICLE_NAMES[parts]}</small></span>`;
    // a game = a photo of its place + its particles (changeable) + music, on the picture screen
    b.addEventListener("click", () => {
      picDraft = {
        img: gamePhoto(w),
        sound: saved?.sound || GAME_MUSIC[w.id] || { service: "builtin", name: "Calm sounds", item: "Soft wind" },
        frame: saved ? picFrame(saved) : null,
        particles: parts,
        game: w.id,
      };
      openPicture();
    });
    box.appendChild(b);
  }
}
backTo["screen-gamepick"] = () => openSource(); // (no longer reached: games are picked on the refuge choice)
// photo of each game's place: public/games/<id>.jpg (in the repo, replace a file to change it):
// Gwen's screenshots for Hollow Knight (hkc, hks), a frame of the game's local video otherwise
const gamePhoto = (w) => `./games/${w.id}.jpg`;
// music preset for a game (mock Spotify; City of Tears plays its local recording)
const GAME_MUSIC = {
  hkc: { service: "spotify", name: "Spotify", item: "City of Tears", url: "./videos/hk-city.m4a" },
};
// an existing refuge's music: the sound of its game's local recording (public/videos, git-ignored)
const gameMusic = (w) =>
  w.id === "hkc"
    ? { service: "game", name: "Game", item: "City of Tears", url: "./videos/hk-city.m4a" }
    : { service: "game", name: "Game", item: w.name, url: `./videos/${w.id}.mp4` };

/* The picture's screen is also its framing: as for a video, drag the picture to move it, pinch to zoom
 * (the mouse wheel on a computer); a tap on the circle chooses another picture */
let picDraft = null, // { img, sound: { service, name, item }, frame: { x, y, z } }
  picPv = null; // the picture in the circle, once loaded
function openPicture() {
  show("screen-picture");
  picPv?.destroy();
  picPv = null;
  const circle = $("pic-circle"),
    has = !!picDraft.img;
  circle.classList.toggle("empty", !has);
  $("screen-picture").classList.toggle("framing", has);
  circle.setAttribute("aria-label", has ? "Choose another picture" : "Choose a picture");
  $("pic-hint").textContent = has
    ? "Drag the picture to move it, pinch to zoom, tap it to change it"
    : "Choose a picture";
  if (has) {
    const p = (picPv = picturePreview(circle, { img: picDraft.img, frame: picDraft.frame }));
    // its shape is known once loaded: the framing then stays within what the picture allows
    circle
      .querySelector("img")
      .addEventListener("load", () => p === picPv && applyPicFrame(picFrame(picDraft)));
  }
  const s = picDraft.sound;
  $("pic-sound").querySelector(".v").textContent = s ? s.item ? `${s.item} · ${s.name}` : s.name : "Choose";
  $("pic-save").disabled = !(picDraft.img && picDraft.sound);
  renderPicParticles();
  renderPicVoices();
}
// particle choice under the picture: preset by the game (fireflies for a photo of one's own), can be changed.
// Short names on the chips (they all fit, wrapped): the preview over the picture shows what they are.
const PARTICLE_CHIPS = { orbs: "orbs", leaves: "leaves", sparks: "sparks", bubbles: "bubbles" };
// a picture's particles ({ particles, game }): picked under it, else its game's preset, else fireflies
function picParticles(pic) {
  return pic.particles || (pic.game && WORLD_PARTICLES[pic.game]) || "fireflies";
}
function renderPicParticles() {
  const box = $("pic-particles");
  $("pic-pick").hidden = false; // also before a picture is chosen (Gwen 17.12)
  box.innerHTML = "";
  const cur = picParticles(picDraft);
  for (const id of [...PARTICLE_STYLES, "none"]) {
    const b = document.createElement("button");
    b.className = "chip" + (id === cur ? " on" : "");
    b.textContent = id === "none" ? "none" : PARTICLE_CHIPS[id] || PARTICLE_NAMES[id];
    b.title = id === "none" ? "No particles" : PARTICLE_NAMES[id];
    b.addEventListener("click", () => {
      picDraft.particles = id;
      renderPicParticles();
    });
    box.appendChild(b);
  }
  picFx.show(cur !== "none" ? cur : null);
}
/* Breathing sound of one's own refuge (the guide's, src/ambience.js PRESETS): wind by default. Tapping one
 * plays it over a slow breath (4 s in, 6 s out, as the home); the speaker button stops or restarts it. */
const VOICES = ["wind", "cave", "spring", "dusk", "meadow", "campfire", "snow", "forest", "reef", "aurora"];
let voicePv = 0; // rAF of the preview (0: silent)
function playVoice(name) {
  stopVoice();
  BreathVoice.start(name);
  const t0 = performance.now();
  const tick = (now) => {
    const t = ((now - t0) / 1000 + BreathVoice.lead()) % 10;
    BreathVoice.update(t < 4 ? { phase: "in", u: t / 4 } : { phase: "out", u: (t - 4) / 6 }, 1);
    voicePv = requestAnimationFrame(tick);
  };
  voicePv = requestAnimationFrame(tick);
  $("pic-voice-mute").classList.remove("muted");
  $("pic-voice-mute").title = "Stop";
}
function stopVoice() {
  if (voicePv) {
    cancelAnimationFrame(voicePv);
    voicePv = 0;
    BreathVoice.stop();
  }
  $("pic-voice-mute").classList.add("muted");
  $("pic-voice-mute").title = "Listen";
}
function renderPicVoices() {
  const box = $("pic-voices"),
    cur = picDraft.voice || "wind";
  box.innerHTML = "";
  for (const id of VOICES) {
    const b = document.createElement("button");
    b.className = "chip" + (id === cur ? " on" : "");
    b.textContent = id;
    b.addEventListener("click", () => {
      picDraft.voice = id;
      renderPicVoices();
      playVoice(id);
    });
    box.appendChild(b);
  }
}
$("pic-voice-mute").addEventListener("click", () => (voicePv ? stopVoice() : playVoice(picDraft.voice || "wind")));
// the same animation as on the home and the breathing screen (out of the circle's line, rain and snow sliding
// around it), with the home's calm state, only more intense so that the choice shows clearly (Gwen 17.12)
const picFx = fxPreview("pic-fx", {
  // the circle itself (its arcs are hidden while it is empty): radius = half its width
  origin: (cv) => circleOrigin(cv, () => $("pic-circle"), 0.5),
  state: () => homeLevel(homeState),
  boost: 3,
});
onLeave["screen-picture"] = () => {
  picPv?.destroy();
  picPv = null;
  picFx.stop();
  stopVoice();
};
backTo["screen-picture"] = () => openSource();
const picAr = () => arOf($("pic-circle").querySelector("img") || {});
function applyPicFrame(f) {
  picDraft.frame = clampFrame({ x: f.x, y: f.y, z: f.z }, picAr());
  picPv.pic.frame = picDraft.frame;
  picPv.layout();
}
framingGestures($("screen-picture"), {
  active: () => !!(picPv && picDraft?.frame && $("pic-circle").querySelector("img")?.naturalWidth),
  get: () => picDraft.frame,
  apply: applyPicFrame,
  ar: picAr,
  circle: $("pic-circle"),
  skip: "#pic-controls, #pic-pick, #back-btn",
  onTap: () => $("pic-file").click(),
});
$("pic-circle").addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    $("pic-file").click();
  }
});
$("pic-file").addEventListener("change", (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  // made smaller (long side 1600 px, JPEG) so that it fits in the browser's storage
  const url = URL.createObjectURL(f),
    im = new Image();
  im.onload = () => {
    const k = Math.min(1, 1600 / Math.max(im.width, im.height)),
      c = document.createElement("canvas");
    c.width = Math.round(im.width * k);
    c.height = Math.round(im.height * k);
    c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
    picDraft.img = c.toDataURL("image/jpeg", 0.85);
    picDraft.frame = null; // another picture: framed whole, then by hand
    URL.revokeObjectURL(url);
    openPicture();
  };
  im.src = url;
});
$("pic-sound").addEventListener("click", openSound);
$("pic-save").addEventListener("click", () => {
  store.set("pic." + MINE.id, picDraft);
  // a picture refuge replaces a video one
  for (const k of ["yt.", "seg.", "frame.", "game."]) localStorage.removeItem("breather." + k + MINE.id);
  if (picDraft.game) store.set("game." + MINE.id, picDraft.game); // a game's photo keeps the game's guide sound
  afterRefuge();
});

/* Music sources. Streaming: an account to connect (mock-up). Others work without an account. */
const SOUND_SOURCES = [
  { id: "spotify", name: "Spotify", note: "Connect your account", account: true },
  { id: "apple", name: "Apple Music", note: "Connect your account", account: true },
  { id: "ytmusic", name: "YouTube Music", note: "Connect your account", account: true },
  { id: "tidal", name: "Tidal", note: "Connect your account", account: true },
  { id: "deezer", name: "Deezer", note: "Connect your account", account: true },
  { id: "file", name: "A file on this phone", note: "MP3, M4A, WAV…" },
  { id: "builtin", name: "Calm sounds", note: "Made by the app, no account needed", item: "Soft wind" },
  { id: "none", name: "No music", note: "Only the breathing sound" },
];
// mock search once an account is "connected" (double tap on the field: "hollow knight", main.js fillDemo).
// Only City of Tears plays: the local sound of the City of Tears video (public/videos/hk-city.m4a, git-ignored)
const MOCK_TRACKS = [
  ["Hollow Knight", "1:36"],
  ["City of Tears", "2:58", "./videos/hk-city.m4a"],
  ["Mantis Lords", "1:45"],
  ["Greenpath", "3:37"],
  ["Dirtmouth", "1:55"],
  ["Enter Hallownest", "1:29"],
  ["Reflection", "1:39"],
  ["Hive Knight", "2:02"],
];
const initial = (n) => n[0];
// the sources that are not a service: a small line icon instead of an initial
const icon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const SOURCE_ICONS = {
  file: icon("M7 3h7l4 4v14H7zM14 3v4h4"),
  builtin: icon("M3 12c2-4 4-4 6 0s4 4 6 0 4-4 6 0"),
  none: icon("M5 5l14 14M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18"),
};
function sourceRow(src, sub, onClick) {
  const b = document.createElement("button");
  b.className = "row-btn";
  b.innerHTML = `<span class="badge">${SOURCE_ICONS[src.id] || initial(src.name)}</span><span class="k">${src.name}<small>${sub}</small></span><span class="chev">›</span>`;
  b.addEventListener("click", onClick);
  return b;
}
function openSound() {
  show("screen-sound");
  const list = $("sound-list");
  list.innerHTML = "";
  for (const src of SOUND_SOURCES) {
    const connected = src.account && store.get("connected." + src.id, false);
    const sub = connected ? "Connected" : src.note;
    list.appendChild(
      sourceRow(src, sub, () => {
        if (src.account) return openConnect(src);
        if (src.id === "file") return $("sound-file").click();
        picDraft.sound = { service: src.id, name: src.name, item: src.item || null };
        openPicture();
      }),
    );
  }
}
backTo["screen-sound"] = openPicture;
$("sound-file").addEventListener("change", (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  if (picFileUrl) URL.revokeObjectURL(picFileUrl);
  picFileUrl = URL.createObjectURL(f);
  picDraft.sound = { service: "file", name: "File", item: f.name.replace(/\.[^.]+$/, "") };
  openPicture();
});

let connecting = null;
function openConnect(src) {
  show("screen-connect");
  clearTimeout(connecting);
  const connected = store.get("connected." + src.id, false);
  $("connect-badge").textContent = initial(src.name);
  $("connect-title").textContent = connected ? src.name : `Connect your ${src.name} account`;
  $("connect-text").textContent = connected
    ? "Search what plays in your refuge"
    : `Virtual refuge only reads your playlists and plays the one you choose during a session. You sign in on ${src.name}: your password is never seen here.`;
  const btn = $("connect-btn");
  btn.hidden = connected;
  btn.disabled = false;
  btn.textContent = `Connect ${src.name}`;
  btn.onclick = () => {
    btn.disabled = true;
    btn.textContent = "Connecting…";
    connecting = setTimeout(() => {
      store.set("connected." + src.id, true);
      openConnect(src);
    }, 1400);
  };
  connectSrc = src;
  $("connect-search-box").hidden = !connected;
  $("connect-search").value = "";
  $("screen-connect").classList.toggle("searching", connected);
  showResults("");
}
let connectSrc = null;
// results of the mock search: the Hollow Knight soundtrack for "hollow" / "knight" / a track's name
function showResults(q) {
  const list = $("connect-list");
  q = q.trim().toLowerCase();
  list.innerHTML = "";
  list.hidden = !q;
  if (!q) return;
  const hits = MOCK_TRACKS.filter(([t]) => /hollow|knight|larkin/.test(q) || t.toLowerCase().includes(q));
  if (!hits.length) {
    list.innerHTML = '<p class="sub">No results</p>';
    return;
  }
  hits.forEach(([title, dur, url], i) => {
    const b = document.createElement("button");
    b.className = "row-btn track";
    b.innerHTML = `<span class="n">${i + 1}</span><span class="k">${title}<small>Christopher Larkin</small></span><span class="dur">${dur}</span>`;
    b.addEventListener("click", () => {
      picDraft.sound = { service: connectSrc.id, name: connectSrc.name, item: title, url: url || null };
      openPicture();
    });
    list.appendChild(b);
  });
}
$("connect-search").addEventListener("input", (e) => showResults(e.target.value));
onLeave["screen-connect"] = () => clearTimeout(connecting);
backTo["screen-connect"] = openSound;

// first screen: from the address (#v1, #create, #game, #game/hk, #parallax, #parallax/hk: the game page comes back there), landing otherwise
route(location.hash.slice(1));
Settings.probe(); // is SimData running? (otherwise the simulation is used)

// demo shortcut: a double-click on a YouTube link field fills it with Gwen's video
const DEMO_URL = "https://www.youtube.com/watch?v=GexxCkuNY9U&list=RDGexxCkuNY9U";
const demoField = (e) => e.target.closest?.("#define-url, input.url, #connect-search");
let filledAt = 0;
function fillDemo(inp) {
  if (performance.now() - filledAt < 600) return; // a double tap that also fires dblclick: filled once
  filledAt = performance.now();
  inp.value = inp.id === "connect-search" ? "hollow knight" : DEMO_URL; // (mock music search)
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
      // Create your refuge: its video or picture, excerpt, framing and symptoms
      // (and the mock-up streaming accounts, so that "Connect" can be shown again)
      keys
        .filter((k) => k.startsWith("breather.") && (k.includes("." + MINE.id) || k.startsWith("breather.connected.")))
        .forEach((k) => localStorage.removeItem(k));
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
