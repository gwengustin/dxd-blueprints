import { BreathVoice } from "./ambience.js";
import { Bio, smooth } from "./biodata.js";
import { Companion } from "./companion.js";
import { $ } from "./dom.js";
import { Particles, WORLD_PARTICLES } from "./particles.js";
import { Settings, mountSettings, particleListeners } from "./settings.js";
import { store } from "./store.js";
import { T } from "./tracks.js";
import { MINE, WORLDS } from "./worlds.js";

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

/* Screens: each one may clean up when it is left (players of its previews) and has its back arrow's target */
const onLeave = {},
  backTo = {};
let current = "screen-home";
let show = function (screen) {
  if (screen !== current) onLeave[current]?.();
  // nothing of the game choice keeps playing on another screen
  if (screen !== "screen-games")
    document.querySelectorAll(".game-slide .snd").forEach((v) => (v.pause(), (v.muted = true)));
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
    screen === "screen-games" || // v4 in game parallax
    screen === "screen-choose"; // v1 (the settings also change the version)
  // the developer menu also on the landing, the tracks' choice (Gwen 18.12), without the quick sound controls
  const dev = gear || screen === "screen-home";
  $("gear").hidden = !dev;
  // also in v2's menus while their music plays; never during v2's tutorial (Gwen 18.12)
  $("quick").hidden = (!gear && !T.menuMusicOn?.(screen)) || !!T.inTutorial?.();
  $("q-vibe").hidden = !window.Capacitor?.isNativePlatform?.(); // vibration: in the phone app only
  if ($("tuto-skip")) $("tuto-skip").hidden = !T.skipOn?.(screen); // v2: the tutorial's Skip
  // v2: the settings panel leaves the phone (#phone clips it) so that on desktop it sits on the screen's right
  // (style.css); elsewhere it stays inside the phone
  let v2 = false;
  try {
    v2 =
      (create && ["screen-refuge", "screen-define", "screen-settings", "screen-calibrate"].includes(screen)) ||
      (screen === "screen-breathe" && origin === "create");
  } catch {} // (origin is declared further down)
  document.body.classList.toggle("v2", v2);
  // the whole v2 track, whatever the screen (its top bar, Reset and ⚙ places: create.css); mode may not be set yet
  document.body.classList.toggle("track-v2", create || /^#(v2|create)\b/.test(location.hash));
  const host = v2 ? document.body : $("phone");
  if (Settings.el && Settings.el.parentNode !== host) host.appendChild(Settings.el);
  document.querySelectorAll("#quick .q.open").forEach((q) => q.classList.remove("open"));
  if (!dev) Settings.el?.classList.remove("show");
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
/* Local copy of a game refuge's video (public/v1/videos/<refuge id>.mp4, already cut to its excerpt, see README):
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
const localVideo = (w) => (w.custom ? null : `v1/videos/${w.id}.mp4`);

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
  const pic = $("world-layer").classList.contains("pic") && T.picShown;
  const r = pic
    ? frameRect(W, H, c.x, c.y, pic.frame, T.arOf($("pic-layer")))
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
/* Create your refuge: the dark around the circle (Gwen 17.12, "the wide soft style"): clear inside the circle
 * (r: the arc's radius on screen), then a long, very smooth falloff (many eased stops) that only gets dark near
 * the screen's sides (VIG_FALL × d, d: distance from the centre to the farthest corner; without d, in circle
 * radii); it opens with the circle (r follows its size), and at the very end (edges 0.85 → 1) to the whole
 * screen. at: the gradient's centre (CSS position). The home (homeVignette), the calibration's end and the
 * session all draw it here, so that one follows on from the other without a jump. */
const VIG_FALL = 0.85, // falloff, as a share of d (to about the screen's corners)
  VIG_FALL_R = 3, // … in circle radii when d is not known (the home's CSS vignette)
  VIG_STOPS = 16;
export function circleVignette(r, edges, at = "center", d = 0) {
  const end = d ? smooth(0.85, 1, edges) : 0,
    inner = r * 0.95 + (d * 0.9 - r * 0.95) * end,
    // a strong black vignette, the circle's centre clear (Gwen 17.12, as on 13.12): short and dark at the start,
    // longer and lighter as the circle opens
    fall = (d ? d * VIG_FALL * (0.4 + 0.6 * edges) : r * VIG_FALL_R * (0.5 + 0.5 * edges)) + d * 0.5 * end,
    dark = 0.95 - 0.5 * edges,
    stops = [];
  for (let i = 0; i <= VIG_STOPS; i++) {
    const k = i / VIG_STOPS;
    stops.push(`rgba(0, 0, 0, ${(dark * k * k * (3 - 2 * k)).toFixed(4)}) ${(inner + fall * k).toFixed(1)}px`);
  }
  return `radial-gradient(circle at ${at}, ${stops.join(", ")})`;
}
// the breathing circle's arc radius on screen (px), at its current size
export const guideR = () => ($("guide").getBoundingClientRect().width / 300) * ARC.r;
function drawVignette(edges, r = null) {
  const { x, y, d } = reveal;
  if (r !== null) {
    $("vignette").style.background = circleVignette(r, edges, `${x.toFixed(1)}px ${y.toFixed(1)}px`, d);
    return;
  }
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
// no dragging of the refuge while breathing (Gwen 17.12): its framing is set in the menu only (picture screen)
function relayout() {
  layoutWorld();
  if ($("refuge-circle")?.classList.contains("start-look")) T.homeVignette($("refuge-circle"));
  previews.forEach((p) => p.layout());
  if (!running) {
    T.layoutTiles();
    T.layoutPreview();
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
// the ball's opacity from its distance to the nearest gap's middle (rad): it fades out along the arc's last stretch
// and is gone at the arc's end, so that it vanishes into the hole and comes out of it on the next arc (Gwen 17.12)
const ballInGap = (toCut) => smooth(GAP, GAP * 2, toCut);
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
// the calibration's arcs and cues, split at m (rad): the guide's split here, the person's own while it runs
export function drawCalArcs(m) {
  $("cal-arc-in")?.setAttribute("d", arcPath(GAP, m - GAP));
  $("cal-arc-out")?.setAttribute("d", arcPath(m + GAP, 2 * Math.PI - GAP));
  $("cal-cue-in-path")?.setAttribute("d", arcPath(GAP, m - GAP, CUE_R));
  $("cal-cue-out-path")?.setAttribute("d", arcPath(m + GAP, 2 * Math.PI - GAP, CUE_R));
}
/* The gaps (Gwen 18.12): only the breathing circle has them, where its ball goes from one breath to the next; the
 * other circles (home, picture screen) are whole. The session's arcs are also the staged home's (a picture refuge):
 * whole there, their gaps open as the breathing starts (setArcGap). */
let arcGap = GAP; // the session arcs' half-gap now (rad)
let gapAnim = 0;
function drawSessionArcs() {
  const m = 2 * Math.PI * inRatio(),
    g = arcGap;
  $("arc-in").setAttribute("d", arcPath(g, m - g));
  $("arc-out").setAttribute("d", arcPath(m + g, 2 * Math.PI - g));
  // the cues' paths: the guide's arcs just outside the edge (clockwise, the letters stand outwards)
  $("cue-in-path")?.setAttribute("d", arcPath(GAP, m - GAP, CUE_R));
  $("cue-out-path")?.setAttribute("d", arcPath(m + GAP, 2 * Math.PI - GAP, CUE_R));
}
// the session arcs' gaps: closed (0, the staged home) or open (GAP, breathing), eased over ms (0: at once)
function setArcGap(to, ms = 0) {
  cancelAnimationFrame(gapAnim);
  const from = arcGap,
    t0 = performance.now();
  const frame = (now) => {
    const k = ms ? Math.min(1, (now - t0) / ms) : 1;
    arcGap = from + (to - from) * (0.5 - 0.5 * Math.cos(Math.PI * k));
    drawSessionArcs();
    if (k < 1) gapAnim = requestAnimationFrame(frame);
  };
  frame(t0);
}
const currentArcGap = () => arcGap;
export function drawArcs() {
  const m = 2 * Math.PI * inRatio();
  drawSessionArcs();
  // whole circles: two arcs that meet (the split stays, nothing shows it)
  for (const id of ["home", "set", "pic"]) {
    $(id + "-arc-in")?.setAttribute("d", arcPath(0, m));
    $(id + "-arc-out")?.setAttribute("d", arcPath(m, 2 * Math.PI));
  }
  $("circle-label-path")?.setAttribute("d", arcPath(m + GAP, m + GAP + Math.PI, LABEL_R));
  drawCalArcs(m);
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
  WIN_BLUR = 8; // px of blur before the sharpness rises (× (1 − sharp)², Gwen 17.12)
const VIGNETTE_BREATH = 0.35; // how much the vignette opens / closes with each breath
const SAT0 = 0.4; // the refuge's saturation at the start (Gwen 17.12: never fully grey), up to 1 with the colour
/* Create your refuge: the look of the breathing screen from its window { size, color, sharp } (0 → 1 each):
 * circle size, the vignette's opening, the refuge's opacity, saturation and blur. The staged home uses it too. */
const lookEdges = (size) => Math.pow(size, 1.3);
function applyLook(L, edges = lookEdges(L.size)) {
  const sc = WIN_MIN + (1 - WIN_MIN) * L.size;
  $("guide").style.transform = `translate(-50%, -50%) scale(${sc.toFixed(3)})`;
  $("guide").style.setProperty("--cue-k", (1 / sc).toFixed(3)); // the arcs' cues keep their size
  // the blur only around the circle: its centre stays sharp (Gwen 17.12), the sharpness clears the surroundings
  setWorldFilter(`saturate(${(SAT0 + (1 - SAT0) * L.color).toFixed(3)})`);
  const r = guideR(),
    v = $("blur-veil"),
    b = (WIN_BLUR * (1 - L.sharp) ** 2).toFixed(2) + "px",
    m = `radial-gradient(circle at ${reveal.x.toFixed(1)}px ${reveal.y.toFixed(1)}px, transparent ${(r * 0.85).toFixed(1)}px, #000 ${(r * 1.5).toFixed(1)}px)`;
  v.style.backdropFilter = v.style.webkitBackdropFilter = `blur(${b})`;
  v.style.maskImage = v.style.webkitMaskImage = m;
  drawVignette(edges, r);
}
// the look a session of Create your refuge ended on: the home keeps it until the app is opened again (Gwen 17.12)
let endLook = null;
const homeEndLook = () => endLook;
const VIDEO_DELAY = 3; // s before the refuge may start to show
// the refuge's grey and blur on the picture / video only, not on the vignette over it: a blurred vignette lets
// the picture show through along the screen's edges (a glow on the sides, Gwen 17.12)
function setWorldFilter(f) {
  $("pic-layer").style.filter = f;
  $("yt-wrap").style.filter = f;
  $("world-layer").style.filter = "";
}
let lastLook = null; // Create your refuge: the session's current look (kept by the home on "I feel good")
let picAtOnce = false; // a picture refuge (Create your refuge): shown from the first frame, as on the home
const MUSIC_RISE = 5; // %/s: at least 20 s from silence to full music
const MUSIC_DUCK = 0.6; // guide sound lowered by up to 60 % under the full music
let partLvl = 0, // Create your refuge: the particles' level in a session (0 = tense → 1 = calm: fewer, slower)
  partMax = 0; // its highest (calmest) level in the session: it never falls more than PART_TOL under it
const PART_TOL = 0.05; // the particles may come back a little (Gwen 18.12: "un petit peu toléré"), no more
let sessionT0 = 0,
  musicVol = 0,
  sessionInit = { size: 0, color: 0, sharp: 0 };
function step(now) {
  // on the first frame, the requestAnimationFrame timestamp can precede the click: durations are clamped to 0
  const dt = Math.max(0, Math.min(0.1, (now - lastFrame) / 1000));
  lastFrame = now;
  Bio.step(dt);
  // what the visuals show: the data, held back at the start of the exercise (Bio.ramp)
  const ramp = Bio.ramp,
    calm = Math.min(Bio.calm, ramp),
    stab = Math.min(Bio.stab, ramp),
    win = {};
  for (const k of ["size", "color", "sharp"]) win[k] = Math.min(Bio.win[k], Math.max(sessionInit[k], ramp));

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
  ball.style.opacity = ballInGap(toCut);

  // the centre shows up first, then the edges; never during the first seconds,
  // while YouTube may still be drawing its play / pause icons
  const intro = picAtOnce ? 1 : smooth(VIDEO_DELAY, VIDEO_DELAY + 2, (now - sessionT0) / 1000);
  // Create your refuge: the refuge shows from the start, dim, in a small clear centre (grey and blurred by the
  // window's colour / sharpness), and the vignette opens as the window's channels grow (Gwen 17.12: not late)
  const create = origin === "create",
    wAvg = create ? (win.size + win.color + win.sharp) / 3 : 0;
  const world = (create ? Math.max(0.6, smooth(0.1, 0.5, stab), wAvg) : smooth(0.1, 0.5, stab)) * intro;
  // the vignette breathes with the guide: it opens on the inhale, closes on the exhale
  // (Create your refuge: the opening follows the circle's size, Bio.win.size, Gwen 17.12)
  // (the home's vignette is closed unless a session was done, homeEdges in create.js: from there it opens to the
  // circle's size over the first 20 s, no jump)
  const open = create
      ? (endLook ? lookEdges(endLook.size) : 0) +
        (lookEdges(win.size) - (endLook ? lookEdges(endLook.size) : 0)) * smooth(0, 20, (now - sessionT0) / 1000)
      : smooth(0.1, 0.8, stab),
    fill =
      b.phase === "in"
        ? (1 - Math.cos(b.u * Math.PI)) / 2
        : (1 + Math.cos(b.u * Math.PI)) / 2;
  const edges = create
    ? Math.min(1, open + VIGNETTE_BREATH * fill) // opens on the inhale from where it is, back on the exhale (Gwen 17.12)
    : Math.max(0, open + VIGNETTE_BREATH * (fill - 0.5) * smooth(0, 0.15, open));
  if (!create) drawVignette(edges, null);
  if (create) lastLook = { world, color: win.color, sharp: win.sharp, size: win.size, part: partLvl };
  // if calm drops, only the guide comes back to lead again; nothing is taken away
  const guideFade = 1 - 0.85 * smooth(0.35, 1, calm);
  $("world-layer").style.opacity = world;
  // Create your refuge: the breathing window (Bio.win, src/biodata.js) — circle size = breathing rate,
  // colour = coherence + RMSSD, sharpness = tonic EDA (paused by phasic peaks); each only grows
  if (origin === "create") applyLook(win, edges);
  else {
    setWorldFilter("");
    $("blur-veil").style.backdropFilter = $("blur-veil").style.webkitBackdropFilter = "";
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
  // Create your refuge: no brightness veil (Gwen 17.12: the session must start exactly as the home looks, and the
  // veil darkened it by up to 45 % on each exhale); the vignette already breathes with the guide there
  // and its exhale vibration is long, steady and light (Gwen 18.12)
  Companion.update(b, guideFade, origin === "create" ? null : $("dim"), origin === "create");
  // Create your refuge: the particles follow the person's actual state (Gwen 17.12: a downpour while calm was wrong),
  // as on the home: from the home's level, then the measured state (Bio.state), only ever calmer (positive
  // feedback); the session's progress (stab) can only add to it. Elsewhere: progress and calm, from a tense start.
  if (origin === "create") {
    const st = Bio.state;
    // the state, not held back (Gwen 18.12); fewer particles as calm comes, a few may come back (PART_TOL)
    const lvl = Math.max(stab, st == null ? partLvl : T.homeLevel(st));
    partMax = Math.max(partMax, lvl);
    partLvl = Math.max(partMax - PART_TOL, lvl);
    Particles.update(dt, partLvl, partLvl, fill, true);
  } else Particles.update(dt, calm, stab, fill, true); // a session: many fast particles while tense

  // the music follows progress, but never rises faster than MUSIC_RISE (no sudden entry)
  musicVol = Math.min(
    100 * smooth(0.05, 0.9, stab),
    musicVol + MUSIC_RISE * dt,
  );
  const vol = Math.round(musicVol);
  if (T.picAudio)
    T.picAudio.volume = Math.min(1, Settings.muted ? 0 : (vol / 100) * Settings.musicVolume);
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
// crisis: opened by the refuge home's check
function startSession(from, crisis = false) {
  const w = currentWorld();
  // Create your refuge with a picture + music instead of a video
  const pic = from === "create" && w.id === MINE.id ? T.savedPicture() : null;
  if (!pic && !ytInfoFor(w)) {
    alertField();
    return;
  }
  if (!pic && startLoading) return; // its video is still buffering (10 s at most)
  setArcGap(GAP, 1200); // the staged home's whole circle opens its gaps as the breathing starts
  if (pic) T.usePicture(pic);
  else {
    T.usePicture(null);
    preloadWorld();
  }
  // the refuge starts hidden: no fade from the previous session's opacity
  const layer = $("world-layer");
  layer.style.transition = "none";
  // Create your refuge with a picture: it is already there, as the home showed it (no black)
  picAtOnce = !!pic && from === "create";
  layer.style.opacity = picAtOnce ? T.homeLook().world : 0;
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
  // Create your refuge: the session starts exactly as the home looks (window and particles), then only rises
  const home = origin === "create" ? T.homeLook() : null;
  partLvl = partMax = home ? home.part : 0; // the particles carry on from the home, exactly
  sessionInit = home || { size: 0, color: 0, sharp: 0 }; // the look the visuals start from (step)
  Bio.start(now, false, home && { size: home.size, color: home.color, sharp: home.sharp });
  resetPacer(now);
  // a preselected game: its own sound; one's own picture: the breathing sound chosen with it (wind by default)
  // the one chosen in the tutorial's breathing step (voice.mine) wins
  BreathVoice.start(
    (w.id === MINE.id && store.get("voice." + MINE.id, null)) ||
      (w.id === MINE.id && !T.mineGame() && T.savedPicture()?.voice) ||
      ((w.id === MINE.id && T.mineGame()) || w).sound,
  );
  running = true;
  requestAnimationFrame(frame);
  startParticles();
  if (pic) T.playPicMusic();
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
  const chosen = mine && T.savedPicture() ? T.picParticles(T.savedPicture()) : null;
  if (w?.id === MINE.id) w = T.mineGame() || w; // Create your refuge with a preselected game: its particles
  const style = chosen || (Settings.particleStyle === "auto" ? WORLD_PARTICLES[w?.id] || "fireflies" : Settings.particleStyle);
  return style === "none" ? null : style;
}
function startParticles() {
  // Create your refuge: they come out of the guide's circle (its size follows the breathing window), v2's look
  Particles.rich = origin === "create";
  Particles.start(
    $("particles"),
    refugeParticles(origin === "create"),
    origin === "create" ? T.circleOrigin($("particles"), () => $("guide")) : null,
    origin === "create", // from the staged home: the same particles go on
  );
}
particleListeners.push(() => {
  if (current === "screen-breathe" && running) startParticles();
  if (current === "screen-refuge") T.showHomeParticles();
});
// "Finish": the screen fades to black with the music and the guide sound, then back to the refuge choice
const FADE_OUT = 1.5; // s
let finishing = false;
$("stop-btn").addEventListener("click", () => {
  if (finishing) return;
  finishing = true;
  if (origin === "create") T.sessionDone?.(); // its date, for the regularity (create.js)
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
  if (toHome && lastLook) endLook = { ...lastLook };
  // a picture refuge's home plays its music: the session's goes on into it rather than stopping (create.js)
  if (toHome && T.savedPicture() && !T.playable(T.savedRefuge())) T.carryMusicHome?.();
  const veil0 = +$("dim").style.opacity || 0, // Create your refuge: the veil eases out with the rest
    from = ytPlayer && ytReady ? ytPlayer.getVolume() : 0,
    picFrom = T.picAudio ? T.picAudio.volume : 0,
    t0 = performance.now();
  const tick = setInterval(() => {
    const k = Math.min(1, (performance.now() - t0) / (FADE_OUT * 1000));
    if (ytPlayer && ytReady) ytPlayer.setVolume(Math.round(from * (1 - k)));
    if (T.picAudio) T.picAudio.volume = picFrom * (1 - k);
    // Create your refuge: the refuge stays as the session left it; the home keeps that look (endLook)
    if (toHome && lastLook) applyLook(lastLook);
    if (toHome) $("dim").style.opacity = (veil0 * (1 - k)).toFixed(3);
    if (k < 1) return;
    clearInterval(tick);
    if (ytPlayer && ytReady) ytPlayer.pauseVideo();
    T.picAudio?.pause();
    if (!(toHome && T.savedPicture() && !T.playable(T.savedRefuge()))) Particles.stop(); // staged home: they go on
    BreathVoice.stop();
    Companion.stop($("dim"));
    if (toHome) {
      // back to the home without black: it opens as the exercise left it (small arcs, no labels), then the
      // circle grows back and the rest fades in (style.css: #screen-refuge.returning)
      const scr = $("screen-refuge");
      scr.classList.add("returning", "calm-return"); // calm-return: no screen fade-in (only its texts fade in)
      T.openRefugeHome("create");
      $("screen-breathe").classList.remove("leaving");
      requestAnimationFrame(() => requestAnimationFrame(() => scr.classList.remove("returning")));
    } else {
      show("screen-choose");
      T.renderWorlds();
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
  // calibration length: on every screen of "Create your refuge", the track that has a calibration (Gwen 17.12)
  // (the #v2 address: also during the tutorial, before the refuge home has set mode)
  calibration: () => /^#(v2|create)\b/.test(location.hash) || mode === "create" || (current === "screen-breathe" && origin === "create"),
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
        (Bio.src === "manual" ? "<br>The manual slider (⚙) will be used instead." : "") +
        '<br><button class="link" id="sim-retry">Retry</button>';
      $("sim-retry").onclick = checkSimData;
    }
  });
}
const HOLD_MS = 700; // holding the refuge's circle changes its video
let mode = null; // "create" once the refuge home of Create your refuge is open
const previews = new Set(); // circle and calibration players, laid out again on resize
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

// for the tracks (src/v1, src/v2): the variables above they change
const setWorldId = (v) => (worldId = v);
const setMode = (v) => (mode = v);
function resetYt() {
  ytPlayer.destroy();
  ytPlayer = null;
  ytReady = false;
  ytKey = null;
}

export { ARC, SAT0, applyLook, currentArcGap, setArcGap, homeEndLook, lookEdges, CIRCLE_COVER_DELAY, FADE_OUT, GAP, HOLD_MS, PS, WIN_BLUR, WIN_MIN, arcPt, backTo, ballInGap, circleCenter, current, currentWorld, drawVignette, fitCircle, fitImage, fmtTime, frameRect, framing, inRatio, layoutWorld, loadYtApi, mode, onLeave, openLanding, parseTime, parseYouTube, preloadWorld, previews, px, refugeParticles, resetCover, resetYt, setMode, setRoute, setStartLoading, setWorldFilter, setWorldId, show, startLoading, startSession, step, updateCover, worldId, ytInfoFor, ytPlayer };
