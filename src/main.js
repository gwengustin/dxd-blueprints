import { BreathVoice } from "./ambience.js";
import { Companion, glyphSupported, torchSupported } from "./companion.js";
import { Capacitor } from "@capacitor/core";
import "./style.css";

/* Virtual refuge – visual prototype
 * - Refuge choice on tiles (video games, or a YouTube video framed by the user)
 * - Breathing screen: a ball on a thin circle, inhale (rises, slows down at the top)
 *   then exhale (comes back down slowly); the pace starts from the person's own
 *   and slows down little by little towards the target
 * - The more the crisis settles, the more the refuge appears, the music rises
 *   and the breathing guide fades out.
 */
const $ = (id) => document.getElementById(id);
// settings saved in localStorage (keys still start with "breather.", the app's former name: kept so nothing is lost)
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

/* ---------- Refuges ---------- */
// video: YouTube id; start / end: looped excerpt (s); focus: point of the video placed at the centre
// of the circle (x = 0: aligned left, 1: aligned right); thumb: video frame shown on the tile; sound: guide sound (ambience.js)
const WORLDS = [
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
    id: "hks",
    name: "Hollow Knight Hot Spring",
    video: "Brhhv4O7H7E", // 1:44, looped whole; the knight on the bench, right of centre
    focus: { x: 0.575, y: 0.6 },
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
    start: 8,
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
];
const CUSTOM = WORLDS.find((w) => w.custom);
if (!WORLDS.some((w) => w.id === store.get("world"))) store.set("world", "hk");
// v2: Hollow Knight fully zoomed out → forget a previously saved framing
if (store.get("v", 1) < 2) {
  localStorage.removeItem("breather.frame.hk");
  store.set("v", 2);
}
let worldId = store.get("world", "hk");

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

let show = function (screen) {
  document
    .querySelectorAll(".screen")
    .forEach((s) => s.classList.remove("active"));
  $(screen).classList.add("active");
};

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
function updateCover(cover, state) {
  if (!cover) return;
  clearTimeout(cover.timer);
  if (state === PS.PLAYING)
    cover.timer = setTimeout(() => cover.classList.add("off"), COVER_DELAY);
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
  return Object.assign(d, store.get("frame." + w.id, {}));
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
  if (!running) {
    layoutTiles();
    layoutPreview();
  }
});

/* ---------- Respiration ---------- */
let inspS = store.get("insp", 4),
  expS = store.get("exp", 6);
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
}
/* Adaptive guide: the ball starts from the person's measured pace, a little slower,
 * then slows down cycle after cycle towards the target (inspS / expS), lengthening
 * the exhale relative to the inhale. Durations only change at the end of a cycle. */
const LEAD = 0.25; // the guide is ~25 % slower than the current breathing
const MIN_CYCLE = 5.5; // never faster than ~11 breaths/min, even in the middle of a crisis
const MAX_STEP = 0.15; // a cycle never changes by more than 15 % at once
const meas = {
  cycle: null,
  ratio: null,
  inStart: null,
  outStart: null,
  phase: null,
};
const simUser = { cycle: 3.2, ratio: 0.45 }; // simulated breathing: crisis ≈ 19/min, short exhale
const pacer = { phase: "in", start: 0, dIn: 2, dOut: 2, cycle: 4 };

// called on every SimData message: measures the real inhale / exhale durations
function trackRespiration(phase) {
  const now = performance.now(),
    ph = phase === "inhale" ? "in" : phase === "exhale" ? "out" : null;
  if (!ph || ph === meas.phase) return;
  if (ph === "in") {
    if (meas.inStart && meas.outStart > meas.inStart) {
      const cyc = (now - meas.inStart) / 1000,
        inh = (meas.outStart - meas.inStart) / 1000;
      if (cyc > 1.5 && cyc < 25) {
        meas.cycle = meas.cycle ? 0.5 * meas.cycle + 0.5 * cyc : cyc;
        const r = 1 - inh / cyc;
        meas.ratio = meas.ratio ? 0.5 * meas.ratio + 0.5 * r : r;
      }
    }
    meas.inStart = now;
  } else meas.outStart = now;
  meas.phase = ph;
}
const userBreath = () =>
  simdataLive() && meas.cycle
    ? { cycle: meas.cycle, ratio: meas.ratio, real: true }
    : { ...simUser, real: false };

function planCycle(first) {
  const user = userBreath();
  const tCycle = inspS + expS,
    tRatio = expS / (inspS + expS);
  let cyc = Math.min(
    tCycle,
    Math.max(user.cycle * (1 + LEAD), Math.min(tCycle, MIN_CYCLE)),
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
  // without SimData: the simulated person follows the guide with a lag
  if (!user.real) {
    simUser.cycle += (cyc - simUser.cycle) * 0.4;
    simUser.ratio += (ratio - simUser.ratio) * 0.4;
  }
}
function resetPacer(now) {
  simUser.cycle = 3.2;
  simUser.ratio = 0.45;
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

/* ---------- Biodata → stabilisation ---------- */
// calm: current smoothed state (can drop) → presence of the guide
// stab: progress, only ever rises → refuge and music: a refuge once gained stays visible (positive feedback only)
let src = "simdata",
  calm = 0,
  stab = 0,
  target = 0,
  sessionStart = 0,
  ws = null,
  last = {},
  validFor = 0;
function connectSimData() {
  if (ws) {
    ws.close();
    ws = null;
  }
  try {
    ws = new WebSocket($("ws-url").value.trim());
  } catch {
    return;
  }
  ws.onmessage = (e) => {
    try {
      const d = JSON.parse(e.data);
      lastMsg = performance.now();
      // watch data only (no EEG / calm_index)
      const b = d.biometrics || {};
      last = {
        coh: b.hrv?.coherence,
        rmssd: b.hrv?.rmssd,
        bpm: b.hrv?.bpm,
        edaTonic: b.eda?.tonic,
        edaPhasic: b.eda?.phasic,
        skinTemp: b.watch?.skin_temp,
        accel: b.watch?.accel_g,
        artifact: d.states?.artifact_flag,
        state: d.states?.state_name,
        resp: b.respiration?.phase,
      };
      trackRespiration(last.resp);
    } catch {}
  };
  ws.onclose = () => {
    last.closed = true;
    setTimeout(() => {
      if (src === "simdata" && running) connectSimData();
    }, 3000);
  };
  ws.onopen = () => {
    last = {};
  };
}
let lastMsg = 0;
const simdataLive = () =>
  ws &&
  !last.closed &&
  last.coh !== undefined &&
  performance.now() - lastMsg < 2000;
function updateTarget(dt) {
  if (src === "auto" || (src === "simdata" && !simdataLive())) {
    const m = (performance.now() - sessionStart) / 1000;
    target = Math.min(1, Math.max(0, (m - 8) / 110)); // 8 s of crisis, then ~2 min to settle
  } else if (src === "manual") {
    target = parseFloat($("stab-slider").value);
  } else if (src === "simdata") {
    // count the person's breaths since the start (one per new inhale)
    if (last.resp === "inhale" && trend.lastPhase !== "inhale") trend.breaths++;
    trend.lastPhase = last.resp;
    // "validated" data: no movement artefact, and the state must hold ~10 s
    // (HRV needs several breaths to mean something)
    if (last.artifact || last.accel > MOVE_G) {
      validFor = 0;
      stabWin.length = 0;
      return;
    }
    validFor += dt;
    const now = performance.now();
    stabWin.push({ t: now, v: watchScore(dt), c: last.coh ?? 0 });
    while (stabWin.length && now - stabWin[0].t > STAB_WINDOW * 1000)
      stabWin.shift();
    if (validFor <= STAB_WINDOW) return;
    const n = stabWin.length,
      avg = stabWin.reduce((a, s) => a + s.v, 0) / n,
      coh = stabWin.reduce((a, s) => a + s.c, 0) / n;
    // only the progress since the worst moment of the session counts
    // (never above CALM_REF, so a session started calm can still progress)
    trend.worst = Math.min(trend.worst, avg, CALM_REF);
    const gain = Math.max(0, (avg - trend.worst) / (1 - trend.worst));
    // as soon as the state improves, a faint glow (at most GLOW) appears;
    // the refuge only fully opens with a high HRV coherence (slow, regular breathing)
    const glow = GLOW * Math.pow(gain, 0.35),
      full = gain * smooth(COH_MIN, COH_FULL, coh);
    // the first breaths stay in the dark: they give the baseline
    // (is the state getting worse or better?) before anything lights up
    target = trend.breaths <= DARK_BREATHS ? 0 : Math.max(glow, full);
  }
}

/* Watch-only calm score (0 = crisis, 1 = calm), no EEG.
   live:  HRV coherence (reacts within a few breaths)
   trend: RMSSD, heart rate, breathing rate (measured from respiration.phase),
          tonic EDA (drop from the session peak) and phasic EDA (sweat bursts) */
const STAB_WINDOW = 10; // s of artefact-free data averaged before the score counts
const MOVE_G = 0.15; // accelerometer above this (if sent) = movement, like artifact_flag
const CALM_REF = 0.5; // progress is measured from the session's worst score, at most this
const COH_MIN = 0.4, // average coherence below this: the refuge stays dark
  COH_FULL = 0.7; // from this coherence on, the progress counts fully
const GLOW = 0.35; // max progress from improvement alone (a faint glow, before coherence is high)
const DARK_BREATHS = 3; // full breaths in the dark at the start of a session
const W = { coh: 0.35, rmssd: 0.2, bpm: 0.15, resp: 0.1, edaTonic: 0.1, edaPhasic: 0.1 };
const stabWin = [];
const trend = { edaPeak: 0, parts: null, worst: 1, breaths: 0, lastPhase: null };
const lin = (v, a, b) =>
  v === undefined || v === null || isNaN(v)
    ? null
    : Math.max(0, Math.min(1, (v - a) / (b - a)));
function watchScore(dt) {
  const rate = meas.cycle ? 60 / meas.cycle : null;
  if (last.edaTonic !== undefined)
    trend.edaPeak = Math.max(trend.edaPeak, last.edaTonic);
  const parts = {
    coh: lin(last.coh, 0.1, 0.8),
    rmssd: lin(last.rmssd, 15, 55), // ms
    bpm: lin(last.bpm, 115, 75), // lower = calmer
    resp: lin(rate, 20, 7), // breaths/min, slower = calmer
    edaTonic: trend.edaPeak
      ? lin(trend.edaPeak - last.edaTonic, 0, 0.3 * trend.edaPeak)
      : null,
    edaPhasic: lin(last.edaPhasic, 1, 0), // fewer sweat bursts = calmer
  };
  // trend signals are smoothed (~5 s), coherence stays live
  const k = Math.min(1, dt / 5);
  if (!trend.parts) trend.parts = { ...parts };
  for (const key in parts) {
    if (key === "coh" || parts[key] === null) continue;
    trend.parts[key] =
      trend.parts[key] === null
        ? parts[key]
        : trend.parts[key] + (parts[key] - trend.parts[key]) * k;
  }
  trend.parts.coh = parts.coh;
  let sum = 0,
    wsum = 0;
  for (const key in W)
    if (trend.parts[key] !== null && trend.parts[key] !== undefined) {
      sum += W[key] * trend.parts[key];
      wsum += W[key];
    }
  return wsum ? sum / wsum : 0;
}
const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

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
  updateTarget(dt);
  // rises slowly, falls a little faster (no false "all is well")
  const rate = target > calm ? 0.02 : 0.05;
  calm +=
    Math.max(-rate * dt * 10, Math.min(rate * dt * 10, target - calm)) * 0.5;
  if (src === "manual") calm = target;
  stab = Math.max(stab, calm);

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
    fill = b.phase === "in" ? (1 - Math.cos(b.u * Math.PI)) / 2 : (1 + Math.cos(b.u * Math.PI)) / 2;
  drawVignette(Math.max(0, open + VIGNETTE_BREATH * (fill - 0.5) * smooth(0, 0.15, open)));
  // if calm drops, only the guide comes back to lead again; nothing is taken away
  const guideFade = 1 - 0.85 * smooth(0.35, 1, calm);
  $("world-layer").style.opacity = world;
  // once calm has fully come back, the breathing circle goes away completely (it returns if calm drops)
  $("guide").style.opacity = guideFade * (1 - smooth(0.85, 0.95, calm));
  // the "Breathe in / out" text leaves for good once calm has come back (progress, not current calm)
  $("cue").style.opacity = guideFade * (1 - smooth(0.5, 0.9, stab));
  $("cue").dataset.phase = b.phase; // "in" / "out" cross-fade (style.css)
  // the guide sound also steps back as the refuge's music rises, so that the music is heard
  BreathVoice.update(
    breathAhead(now, BreathVoice.lead() + soundOffset),
    guideFade * (1 - MUSIC_DUCK * (musicVol / 100)),
  );
  Companion.update(b, guideFade, $("dim"));

  // the music follows progress, but never rises faster than MUSIC_RISE (no sudden entry)
  musicVol = Math.min(
    100 * smooth(0.05, 0.9, stab),
    musicVol + MUSIC_RISE * dt,
  );
  const vol = Math.round(musicVol);
  if (ytPlayer && ytReady) {
    ytPlayer.setVolume(muted ? 0 : vol);
    if (ytSeg && ytSeg.end && ytPlayer.getCurrentTime() >= ytSeg.end)
      ytPlayer.seekTo(ytSeg.start, true);
  }

  if ($("debug").classList.contains("show")) {
    $("readout").textContent =
      `progress ${stab.toFixed(2)}  calm ${calm.toFixed(2)} (target ${target.toFixed(2)})\nrefuge ${(world * 100) | 0}%  music ${vol}%  guide ${(guideFade * 100) | 0}%` +
      `\nguide sound ahead by ${((BreathVoice.lead() + soundOffset) * 1000) | 0} ms (audio latency + smoothing ${(BreathVoice.lead() * 1000) | 0} ms, offset ${(soundOffset * 1000) | 0} ms)` +
      `\nbreathing ${userBreath().real ? "measured" : "simulated"} ${(60 / userBreath().cycle).toFixed(1)}/min → guide ${(60 / pacer.cycle).toFixed(1)}/min (${pacer.dIn.toFixed(1)} s / ${pacer.dOut.toFixed(1)} s)` +
      (src === "simdata"
        ? `\nSimData: ${last.closed ? "disconnected" : last.coh === undefined ? "waiting…" : `coherence ${(+last.coh).toFixed(2)}  RMSSD ${Math.round(last.rmssd)} ms  ${Math.round(last.bpm)} bpm  EDA ${(+last.edaTonic).toFixed(1)}/${(+last.edaPhasic).toFixed(2)} µS${last.skinTemp !== undefined ? `  skin ${(+last.skinTemp).toFixed(1)} °C` : ""}  ${last.state || ""}${last.artifact || last.accel > MOVE_G ? " MOVEMENT" : ""}`}`
        : "");
  }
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
function setStartLoading(on) {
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
// "Breathe": straight into the exercise
$("start-btn").addEventListener("click", () => {
  const w = currentWorld();
  if (!ytInfoFor(w)) {
    alertField();
    return;
  }
  preloadWorld();
  if (preview) {
    try {
      preview.destroy();
    } catch {}
    preview = null;
  }
  // the refuge starts hidden: no fade from the previous session's opacity
  const layer = $("world-layer");
  layer.style.transition = "none";
  layer.style.opacity = 0;
  void layer.offsetWidth;
  layer.style.transition = "";
  show("screen-breathe");
  pan = 0;
  layoutWorld();
  const now = performance.now();
  stab = 0;
  calm = 0;
  target = 0;
  validFor = 0;
  stabWin.length = 0;
  trend.edaPeak = 0;
  trend.parts = null;
  trend.worst = 1;
  trend.breaths = 0;
  trend.lastPhase = null;
  musicVol = 0;
  sessionStart = sessionT0 = lastFrame = now;
  resetPacer(now);
  if (src === "simdata" && (!ws || last.closed)) connectSimData();
  BreathVoice.start(w.sound);
  running = true;
  requestAnimationFrame(frame);
  playWorldVideo();
});
// "Finish": the screen fades to black with the music and the guide sound, then back to the refuge choice
const FADE_OUT = 1.5; // s
let finishing = false;
$("stop-btn").addEventListener("click", () => {
  if (finishing) return;
  finishing = true;
  running = false;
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
    BreathVoice.stop();
    Companion.stop($("dim"));
    show("screen-choose");
    renderWorlds();
    black.style.transition = "none";
    black.style.opacity = 0;
    finishing = false;
  }, 50);
});

/* ---------- Settings ---------- */
// opening the settings re-checks SimData
const toggleDebug = () => {
  if ($("debug").classList.toggle("show")) probeSimData();
};
$("gear").addEventListener("click", toggleDebug);
document.addEventListener("keydown", (e) => {
  if (e.key === "d" && e.target.tagName !== "INPUT") toggleDebug();
});
function setSource(value) {
  src = value;
  document.querySelector(`input[name=src][value=${value}]`).checked = true;
  if (src === "simdata") connectSimData();
  else if (ws) {
    ws.close();
    ws = null;
  }
  // the simulation carries on from the current calm
  if (src === "auto") sessionStart = performance.now() - calm * 110000 - 8000;
  $("calm-row").style.display = src === "manual" ? "" : "none"; // the Calm slider only drives manual mode
}
document
  .querySelectorAll("input[name=src]")
  .forEach((r) => r.addEventListener("change", () => setSource(r.value)));
setSource(src);

/* SimData availability: probed at launch, on every return to the refuge choice and each time the
 * settings open. Not found: its option is disabled and the source falls back to the automatic simulation. */
let probing = null;
function probeSimData() {
  if (probing) return probing;
  const state = $("sim-state");
  state.className = "";
  state.textContent = "looking…";
  if (!simdataLive() && (!ws || last.closed)) connectSimData();
  probing = new Promise((resolve) =>
    setTimeout(
      () => {
        probing = null;
        const ok = simdataLive();
        state.className = ok ? "on" : "ko";
        state.textContent = ok ? "connected" : "not found";
        $("src-simdata").disabled = !ok;
        if (!ok && src === "simdata") setSource("auto");
        else if (src !== "simdata" && ws) {
          ws.close(); // only used for the check
          ws = null;
        }
        resolve(ok);
      },
      simdataLive() ? 0 : 1500,
    ),
  );
  return probing;
}
// SimData runs on the PC: in a browser, the machine that serves the page (also from the phone, via
// http://PC-IP:5180); in the Android app, the PC that built it (__LAN_HOST__, see vite.config.js)
const simHost = Capacitor.isNativePlatform()
  ? __LAN_HOST__
  : location.hostname || "localhost";
$("ws-url").value = store.get("ws", `ws://${simHost}:8081`);
$("ws-url").addEventListener("change", () => {
  store.set("ws", $("ws-url").value);
  if (ws) {
    ws.close();
    ws = null;
  }
  probeSimData(); // new address: check it (and switch to it if src is still SimData)
});
const bindBreath = (id, set) => {
  const i = $(id),
    v = $(id + "-v");
  i.value = id === "insp" ? inspS : expS;
  v.textContent = i.value + " s";
  i.addEventListener("input", () => {
    set(parseFloat(i.value));
    v.textContent = i.value + " s";
    store.set(id, parseFloat(i.value));
  });
};
bindBreath("insp", (x) => {
  inspS = x;
  drawArcs();
});
bindBreath("exp", (x) => {
  expS = x;
  drawArcs();
});
drawArcs();

// adjustable framing (saved per refuge)
function syncFrameSliders() {
  const f = framing(currentWorld());
  $("fx").value = f.x;
  $("fy").value = f.y;
  $("fz").value = f.z;
}
for (const id of ["fx", "fy", "fz"])
  $(id).addEventListener("input", () => {
    store.set("frame." + worldId, {
      x: +$("fx").value,
      y: +$("fy").value,
      z: +$("fz").value,
    });
    layoutWorld();
  });
$("frame-reset").addEventListener("click", () => {
  localStorage.removeItem("breather.frame." + worldId);
  syncFrameSliders();
  layoutWorld();
});
$("gear").addEventListener("click", syncFrameSliders);

// checks at launch (and on every return to the refuge choice) that SimData is sending data
function checkSimData() {
  const el = $("sim-check");
  el.className = "sub";
  el.textContent = "Looking for SimData…";
  probeSimData().then((ok) => {
    if (ok) {
      el.className = "sub ok";
      el.textContent = "● SimData connected";
    } else {
      el.className = "sub ko";
      el.innerHTML =
        "SimData is not running (" +
        $("ws-url").value +
        ")." +
        (src === "auto" ? "<br>The simulation will be used instead." : "") +
        '<br><button class="link" id="sim-retry">Retry</button>';
      $("sim-retry").onclick = checkSimData;
    }
  });
}
const _show = show;
show = (screen) => {
  _show(screen);
  if (screen === "screen-choose") checkSimData();
};

$("breath-vol").value = store.get("breathVol", 0.6);
$("breath-vol").addEventListener("input", () => {
  store.set("breathVol", +$("breath-vol").value);
  applyVolume();
});

// guide sound timing: added to the automatic latency compensation, tuned by ear (+ = sound earlier)
let soundOffset = store.get("soundOffset", 0);
$("sound-offset").value = soundOffset;
const showOffset = () =>
  ($("sound-offset-v").textContent =
    (soundOffset > 0 ? "+" : "") + Math.round(soundOffset * 1000) + " ms");
showOffset();
$("sound-offset").addEventListener("input", () => {
  soundOffset = +$("sound-offset").value;
  store.set("soundOffset", soundOffset);
  showOffset();
});

// companions of the guide: brightness, vibration and Glyph (off by default, remembered)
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
// Glyph (Android app only): one effect at a time, or none
const GLYPH_MODES = ["none", "strip", "glow", "around"];
$("opt-glyph").hidden = !glyphSupported;
// earlier versions saved two on / off options
let glyphMode = store.get(
  "glyphMode",
  store.get("glyphStrip", false)
    ? "strip"
    : store.get("glyph", false)
      ? "glow"
      : "none",
);
if (!GLYPH_MODES.includes(glyphMode)) glyphMode = "none";
Companion.glyph = glyphMode;
document.querySelector(`input[name=glyph][value=${glyphMode}]`).checked = true;
document.querySelectorAll("input[name=glyph]").forEach((r) =>
  r.addEventListener("change", () => {
    Companion.glyph = r.value;
    store.set("glyphMode", r.value);
    if (r.value === "none") Companion.stop($("dim"));
  }),
);

// mute: silences the video and the guide sound (remembered between sessions)
let muted = store.get("muted", false);
function applyVolume() {
  BreathVoice.setVolume(muted ? 0 : +$("breath-vol").value);
  $("mute-btn").classList.toggle("muted", muted);
  $("mute-btn").title = muted ? "Sound off" : "Sound on";
}
$("mute-btn").addEventListener("click", () => {
  muted = !muted;
  store.set("muted", muted);
  applyVolume();
});
applyVolume();

renderWorlds();
checkSimData();
preloadWorld();
