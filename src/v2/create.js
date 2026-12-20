import { T } from "../shared/tracks.js";
import { BreathVoice } from "../shared/ambience.js";
import {
  ARC,
  SAT0,
  applyLook,
  homeEndLook,
  lookEdges,
  CIRCLE_COVER_DELAY,
  FADE_OUT,
  GAP,
  HOLD_MS,
  PS,
  WIN_BLUR,
  WIN_MIN,
  arcPt,
  backTo,
  ballInGap,
  circleCenter,
  circleVignette,
  current,
  currentWorld,
  drawCalArcs,
  drawVignette,
  fitCircle,
  fitImage,
  fmtTime,
  frameRect,
  framing,
  guideR,
  inRatio,
  layoutWorld,
  loadYtApi,
  mode,
  onLeave,
  openLanding,
  parseYouTube,
  preloadWorld,
  previews,
  px,
  refugeParticles,
  resetCover,
  resetYt,
  setMode,
  setRoute,
  setStartLoading,
  setWorldFilter,
  setWorldId,
  show,
  startLoading,
  startSession,
  updateCover,
  ytInfoFor,
  ytPlayer,
} from "../shared/app.js";
import { Capacitor, registerPlugin } from "@capacitor/core";
import { Bio, smooth } from "../shared/biodata.js";
import { $ } from "../shared/dom.js";
import {
  PARTICLE_STYLES,
  Particles,
  WORLD_PARTICLES,
  createParticles,
} from "../shared/particles.js";
import { Settings } from "../shared/settings.js";
import { store } from "../shared/store.js";
import {
  EXERCISE_AFTER,
  EXERCISE_WARNING,
  SYMPTOMS,
} from "../shared/symptoms.js";
import { MINE, WORLDS, gamePhoto } from "../shared/worlds.js";
import { createFlight } from "./fireflies.js";
import { SOURCE_ICONS } from "./icons.js";
import screens from "./screens.html?raw";
import "./create.css";

// its screens, before the shared breathing screen (index.html)
$("screen-breathe").insertAdjacentHTML("beforebegin", screens);

// a refuge saved before 17.12: its picture and music moved (public/shared/games, public/shared/audio)
{
  const p = store.get("pic." + MINE.id, null),
    move = (u) =>
      u
        ?.replace(/^\.\/games\//, "./shared/games/")
        .replace(
          /^\.\/(?:videos|audio)\/([\w-]+)\.(?:mp4|m4a|mp3)$/,
          "./shared/audio/$1.mp3",
        );
  if (p && (move(p.img) !== p.img || move(p.sound?.url) !== p.sound?.url))
    store.set("pic." + MINE.id, {
      ...p,
      img: move(p.img),
      sound: p.sound && { ...p.sound, url: move(p.sound.url) },
    });
}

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
  store
    .get("symptoms." + MINE.id, [])
    .filter((id) => SYMPTOMS.some((s) => s.id === id));

/* A looped excerpt of a YouTube video framed in a box (circles, calibration), muted: the caller may unmute it */
function circlePlayer(
  box,
  v,
  onReady,
  fit = fitCircle,
  coverDelay = CIRCLE_COVER_DELAY,
) {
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

/* Refuge home: the refuge in the big circle, the symptoms in the small ones around it.
 * Create: empty circle with a "+" → link, excerpt, framing, calibration; then the circle starts a session
 * (hold it to change the video) and the small "My symptoms" circle below chooses the symptoms to work on: one
 * small circle each, drifting over the page like a firefly, which opens its exercise over the refuge. */
let homePv = null;
/* A preview of the particles outside a session (picture screen, refuge home): the breathing screen's layer,
 * following the homes' slow breath (4 s in / 6 s out, as their vignette), at the start of a session
 * (no calm, no progress yet). style null: no particles. */
// the circle particles come out of, in a canvas's px: centre and radius of el()'s box (its drawn circle: r 115/300)
// half: the gaps' half-width now (rad), 0 for a whole circle (the particles never cross it)
function circleOrigin(cv, el, k = 115 / 300, half = () => 0) {
  return () => {
    const c = cv.getBoundingClientRect(),
      r = el().getBoundingClientRect();
    // gaps: where the arcs open (6 o'clock and between inhale and exhale), angles from 6 o'clock clockwise
    return {
      x: r.left + r.width / 2 - c.left,
      y: r.top + r.height / 2 - c.top,
      r: r.width * k,
      gaps: [0, 2 * Math.PI * inRatio()],
      half: half(),
    };
  };
}
function fxPreview(id, opts = {}) {
  const fx = opts.fx || createParticles();
  if (opts.fade) fx.fade = opts.fade;
  if (opts.bright) fx.bright = opts.bright;
  fx.rich = true; // v2's look (particles.js)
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
        if (cv.width !== cv.clientWidth || cv.height !== cv.clientHeight)
          fx.start(cv, style, opts.origin?.(cv) || null); // resized
        const t = ((now - t0) / 1000) % 10,
          fill =
            t < 4
              ? 0.5 - 0.5 * Math.cos((Math.PI * t) / 4)
              : 0.5 + 0.5 * Math.cos((Math.PI * (t - 4)) / 6);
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
let homeState = 1,
  homeSize = 0, // the breathing rate read on the home (Bio.win.size of the launch reading, a mean)
  homeSizeShown = 0; // the size drawn: eases towards homeSize on every frame (easeHomeSize)
/* The home's look (Gwen 17.12): the exercise's starting image (grey, blurred, never fully grey), its circle and
 * clear area following the breathing rate read on the home, and the particles from the person's state; after a
 * session, the look it ended on (until the app is opened again), still growing if the rate read is slower.
 * A session starts exactly from it. */
function homeLook() {
  const end = homeEndLook();
  return {
    size: Math.max(end?.size ?? 0, homeSizeShown),
    color: end?.color ?? 0,
    sharp: end?.sharp ?? 0,
    world: end?.world ?? 0.6,
    part: Math.max(end?.part ?? 0, homeLevel(homeState)),
  };
}
/* The home's vignette (Gwen 17.12): always there, dark, its clear area the white circle's size; it only opens
 * once a calming session was done (the end look kept by the home) */
const homeEdges = (L) => (homeEndLook() ? lookEdges(L.size) : 0);
const homeFx = fxPreview("home-fx", {
  // out of the home circle's arcs, as on the breathing screen
  origin: (cv) =>
    circleOrigin(cv, () => $("refuge-circle").querySelector(".home-arcs"), undefined, () => GAP),
  state: () => {
    if (mode !== "create") return null;
    // manual slider: followed live on the home (the other sources: the opening check's reading)
    if (Bio.src === "manual") homeState += (Bio.state - homeState) * 0.08;
    return homeLook().part;
  },
  onTick: (st) => applyHomeState(st),
});
/* Bio.state is an absolute score (panic peak ≈ 0.23, calm ≈ 0.8+): stretched so that a crisis shows fully
 * tense on the home (grey, blurred, heavy particles) and calm fully clear */
const homeLevel = (st) => smooth(HOME_TENSE, HOME_CALM, st);
const HOME_TENSE = 0.3,
  HOME_CALM = 0.8;
/* The home's vignette = the breathing screen's first one (circleVignette at edges 0, around the circle at its
 * starting size), as the CSS variable --vig for #refuge-circle.start-look::after (style.css) */
function homeVignette(circle) {
  const L = homeLook();
  circle.style.setProperty(
    "--vig",
    circleVignette(homeClearR(circle), homeEdges(L), "center", farD(circle)),
  );
}
// distance from an element's centre to the screen's farthest corner (the vignette's falloff, as in a session)
function farD(el) {
  const r = el.getBoundingClientRect(),
    ph = $("phone").getBoundingClientRect(),
    x = r.left + r.width / 2 - ph.left,
    y = r.top + r.height / 2 - ph.top;
  return Math.hypot(Math.max(x, ph.width - x), Math.max(y, ph.height - y));
}
// the home's clear area: the session's circle at the size read on the home (its arcs: viewBox 300, as the guide)
const homeClearR = (circle) =>
  (circle.querySelector(".home-arcs").getBoundingClientRect().width / 300) *
  ARC.r *
  ((WIN_MIN + (1 - WIN_MIN) * homeLook().size) / WIN_MIN);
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
function openRefugeHome(m) {
  // the address says v2 from the start, the tutorial included: the "#v2" rules (top bar, ⚙ and Reset at the
  // bottom, no sound buttons during the tutorial) also apply when v2 was opened without it (the phone app's
  // landing, Gwen 18.12)
  if (m === "create") setRoute("v2");
  // the first time, with no refuge yet: the tutorial starts with its welcome (Gwen 17.12)
  if (
    m === "create" &&
    !tutorialDone() &&
    !playable(savedRefuge()) &&
    !savedPicture()
  )
    return openWelcome();
  // a tutorial left before its end (back from the refuge choice, the app closed): nothing it chose is kept, it
  // starts again (Gwen 18.12)
  if (m === "create" && !tutorialDone() && store.get("tutorialPending." + MINE.id, false)) {
    // …unless a refuge was already chosen in it (Gwen 18.12: the app reloaded, Android's permission, the app
    // killed): it is kept and the tutorial goes on from the calibration (back to the welcome still drops it)
    if (playable(savedRefuge()) || savedPicture()) return openCalibration();
    for (const k of ["pic.", "game."]) localStorage.removeItem("breather." + k + MINE.id);
    return openWelcome();
  }
  // a refuge already defined once (before the tutorial existed): the tutorial is never shown again (Gwen 17.12)
  if (m === "create" && !tutorialDone()) store.set("tutorial." + MINE.id, true);
  const from = current;
  setMode(m);
  setRoute("v2");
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
    m === "create" && !refuge && !pic
      ? "Define virtual refuge"
      : "Guided breathing";
  circle.classList.toggle("can-change", m === "create" && !!(refuge || pic));
  // the home looks like the start of the exercise (Gwen 17.12): small circle, only its centre clear, grey and
  // blurred; starting the exercise then only hides the buttons (style.css: #refuge-circle.start-look)
  circle.classList.toggle("start-look", m === "create" && !!(refuge || pic));
  requestAnimationFrame(() => homeVignette(circle));
  setStage(m === "create" && pic && !refuge ? pic : null);
  // the refuge's music softly, as in the menus (Gwen 18.12); the session's own rises from silence with calm
  if (pic) menuMusic();
  else stopMenuMusic();
  if (m === "create" && pic && !refuge) regZoomOut();
  // no refuge yet: "Define virtual refuge" in the middle, as "Start breathing" (no "+", no label on the edge)
  circle.classList.toggle("define-look", m === "create" && !refuge && !pic);
  circle.querySelector(".start-text").innerHTML =
    refuge || pic ? "Start<br />breathing" : "Define<br />virtual refuge";
  circle.setAttribute(
    "aria-label",
    refuge || pic ? "Breathe (hold to change)" : "Add your refuge",
  );
  if (refuge) {
    homePv = circlePlayer(circle, refuge);
    setWorldId(MINE.id);
    preloadWorld(); // the session's video buffers meanwhile
  } else if (pic) {
    homePv = picturePreview(circle, pic);
    circle.querySelector(".yt-cover").classList.add("off"); // shown at once: the home's vignette and breathing apply
    setWorldId(MINE.id);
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
  if (m === "create") requestAnimationFrame(syncWidget); // the widget's preview, once the home is laid out
}
/* Opening the refuge home: no waiting screen, the home shows at once and follows the biodata read live
 * (homeState: circle size, colour, sharpness, particles); only the symptoms' circles arrive a little later
 * (style.css: #screen-refuge.symptoms-later). The reading stops when the home is left. */
const SYMPTOMS_LATER_S = 2.5;
let homeChecking = null,
  symptomsLater = null,
  homeRead = false; // the home has read the biodata once (its size and state are worth going on from)
function homeCheck(later = true) {
  clearInterval(homeChecking);
  clearTimeout(symptomsLater);
  const scr = $("screen-refuge");
  if (later) {
    scr.classList.add("symptoms-later");
    symptomsLater = setTimeout(
      () => scr.classList.remove("symptoms-later"),
      SYMPTOMS_LATER_S * 1000,
    );
  }
  // a launch reading (no session): from the landing it starts afresh; back from a menu (Refuge, settings…) or
  // a session it goes on from what the home showed, so the circle does not shrink and grow back (Gwen 18.12)
  const fresh = later || !homeRead;
  Bio.start(performance.now(), true, fresh ? null : { size: homeSize });
  if (fresh) homeState = 1;
  let first = fresh;
  homeChecking = setInterval(() => {
    if (current !== "screen-refuge") return endHomeCheck(); // left meanwhile
    Bio.step(0.2);
    const st = Bio.state;
    if (st === null) return;
    homeState = first ? st : homeState + (st - homeState) * 0.15; // first reading at once, then smoothed
    first = false;
    homeRead = true;
    homeSize = Bio.win.size;
    easeHomeSize();
  }, 200);
}
/* The reading comes 5 times a second: drawn as it is, the circle would grow by small jumps. The size drawn
 * follows it smoothly on every frame instead (as the session's circle), until it has caught up. */
const HOME_EASE_S = 0.8; // time constant of the size's easing
let homeSizeRaf = 0;
function easeHomeSize() {
  if (homeSizeRaf) return;
  let last = performance.now();
  const tick = (now) => {
    const dt = Math.min(0.1, Math.max(0, now - last) / 1000),
      d = homeSize - homeSizeShown;
    last = now;
    homeSizeShown =
      Math.abs(d) < 1e-4
        ? homeSize
        : homeSizeShown + d * (1 - Math.exp(-dt / HOME_EASE_S));
    const on = current === "screen-refuge";
    if (on && $("screen-breathe").classList.contains("stage")) stageLook();
    else if (on && startLook()) homeVignette($("refuge-circle"));
    homeSizeRaf =
      on && homeSizeShown !== homeSize ? requestAnimationFrame(tick) : 0;
  };
  homeSizeRaf = requestAnimationFrame(tick);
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
  const style =
      mode === "create" && !$("refuge-circle").classList.contains("empty")
        ? refugeParticles(true)
        : null,
    staged = $("screen-breathe").classList.contains("stage");
  homeFx.show(staged ? null : style);
  if (staged) stageFx.show(style);
  else stageFx.stop();
}
// the staged home (a picture refuge): the breathing screen's own particles, going on into the session and back
const stageFx = fxPreview("particles", {
  fx: Particles,
  keep: true,
  origin: (cv) => circleOrigin(cv, () => $("guide"), undefined, () => GAP),
  state: () => homeLook().part,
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
  layer.style.opacity = homeLook().world;
  void layer.offsetWidth;
  layer.style.transition = "";
  $("guide").style.opacity = 1;
  stageLook();
}
// the staged home's look (homeLook): as the breathing screen will start
function stageLook() {
  const L = homeLook();
  $("world-layer").style.opacity = L.world;
  applyLook(L, homeEdges(L));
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
  unveilHome(true);
  // the music goes on into the menus; anywhere else (a session, the landing…) it stops
  queueMicrotask(() => {
    if (!MENU_SCREENS.includes(current)) stopMenuMusic();
  });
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
  if (startLoading || (!ytInfoFor(currentWorld()) && !savedPicture()))
    return startSession("create", crisis);
  const scr = $("screen-refuge");
  // the home already looks like the exercise's start: only the buttons and labels fade out, quickly
  scr.style.setProperty(
    "--enter",
    (startLook() ? ENTER_LOOK_S : ENTER_S) + "s",
  );
  scr.classList.add("entering");
  document.body.classList.add("home-entering");
  stopMenuMusic((startLook() ? ENTER_LOOK_S : ENTER_S) * 1000); // fades out with the home
  entering = setTimeout(
    () => {
      entering = null;
      if (current === "screen-refuge") startSession("create", crisis);
    },
    (startLook() ? ENTER_LOOK_S : ENTER_S) * 1000,
  );
}
// (no back arrow on the home itself: veilHome shows it over the symptoms and their exercises)
backTo["screen-refuge"] = () =>
  inExercise() ? openFace() : inFace() ? unveilHome() : openLanding();

// a small circle's caption: its words curved along the inside of the edge, centred at 12 o'clock, or at
// 6 o'clock (low), still upright (the letters then stand inward of the path, so it runs closer to the edge)
const smallCaption = (
  key,
  words,
  low = false,
) => `<svg class="caption" viewBox="0 0 100 100" aria-hidden="true">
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
      return {
        x: (r.left + r.right) / 2 - b.left,
        y: (r.top + r.bottom) / 2 - b.top,
        r: (r.width / 2) * k + m,
      };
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
      return {
        l: r.left - b.left,
        t: r.top - b.top,
        r: r.right - b.left,
        b: r.bottom - b.top,
      };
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
  closeHomeMenu();
  if (m === "create") return; // symptoms come once the refuge is set, in their own section
  const list = m === "create" ? chosenSymptoms() : [];
  // "My symptoms" (its caption at the bottom), on the arc under the big circle, drifting a little around its
  // place: chooses the symptoms (and changes them)
  const add = document.createElement("button");
  add.className = "small-circle add";
  add.style.setProperty("--slot", 0);
  add.setAttribute("aria-label", "My symptoms");
  add.innerHTML = smallCaption("add", "My symptoms", true);
  add.addEventListener("click", () => openSymptoms());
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
  menuMusic();
  show("screen-symptoms");
}
function renderSymptoms() {
  const list = $("symptom-list");
  list.innerHTML = "";
  for (const sy of SYMPTOMS) {
    const i = symptomDraft.indexOf(sy.id),
      b = document.createElement("button");
    b.className = "row-btn symptom check" + (i < 0 ? " off" : "");
    b.setAttribute("role", "checkbox");
    b.setAttribute("aria-checked", String(i >= 0));
    b.innerHTML = `<span class="badge"></span><span class="k">${sy.name}</span>`;
    b.addEventListener("click", () => {
      if (i < 0) symptomDraft.push(sy.id);
      else symptomDraft.splice(i, 1);
      renderSymptoms();
    });
    list.appendChild(b);
  }
}
backTo["screen-symptoms"] = () =>
  symptomsTutorial ? openExplain(1) : openFace(); // How it works' last step (Gwen 18.12)
$("symptoms-save").addEventListener("click", () => {
  store.set("symptoms." + MINE.id, symptomDraft.slice());
  if (symptomsTutorial)
    openReminders(true); // then the reminders, the tutorial's last step (Gwen 17.12)
  else openFace(); // changed from the symptoms' section: back there
});
/* Reminders (Gwen 17.12: every day, 3 times a week or once a week, and the time): how often and when the refuge
 * invites the person to breathe; the tutorial's last step. Saved as reminders.mine { every, time }: the rhythm
 * "not done for a long time" will be measured against (not sent yet: no notifications in the prototype). */
const REMINDER_EVERY = [
  ["day", "Every day"],
  ["3week", "3 times a week"],
  ["week", "Once a week"],
  ["none", "None"], // no reminder (Gwen 18.12): no appointment missed either
];
let reminderDraft = null,
  remindersTutorial = false;
const savedReminders = () => ({
  every: "3week", // by default 3 times a week (Gwen 18.12)
  time: "20:00",
  ...store.get("reminders." + MINE.id, {}),
});
function openReminders(tutorial = false) {
  remindersTutorial = tutorial === true;
  reminderDraft = savedReminders();
  if (!REMINDER_EVERY.some(([id]) => id === reminderDraft.every))
    reminderDraft.every = "3week"; // an older choice
  if (!/^\d\d:\d\d$/.test(reminderDraft.time)) reminderDraft.time = "20:00";
  $("reminder-time").value = reminderDraft.time;
  $("reminders-save").textContent = remindersTutorial ? "Done" : "Save";
  renderReminders();
  menuMusic();
  show("screen-reminders");
}
function renderReminders() {
  const d = reminderDraft,
    list = $("reminder-list");
  $("reminder-time-field").hidden = d.every === "none"; // no time without a reminder
  list.innerHTML = "";
  for (const [id, name] of REMINDER_EVERY) {
    const b = document.createElement("button");
    b.className = "row-btn symptom" + (d.every === id ? "" : " off");
    b.innerHTML = `<span class="badge"></span><span class="k">${name}</span>`;
    b.addEventListener("click", () => {
      d.every = id;
      renderReminders();
    });
    list.appendChild(b);
  }
}
$("reminder-time").addEventListener(
  "change",
  (e) => (reminderDraft.time = e.target.value || "20:00"),
);
backTo["screen-reminders"] = () =>
  remindersTutorial ? openSymptoms(true) : openRefugeHome("create");
$("reminders-save").addEventListener("click", () => {
  store.set("reminders." + MINE.id, reminderDraft);
  T.remindersSet();
  if (remindersTutorial) endTutorial();
  else openRefugeHome("create");
});
/* The symptoms' section, over the refuge home (Gwen 17.12): the chosen symptoms, each opening its exercise, and
 * their change. Opening it, the vignette closes in around the circle into a dark background (veilHome), the same
 * under the list and the exercises; Back opens it again. */
function openFace() {
  const from = current;
  if (from !== "screen-refuge") openRefugeHome("create");
  renderFace();
  showOverHome("face", from !== "screen-refuge");
}
function renderFace() {
  const list = $("face-list"),
    ids = chosenSymptoms();
  list.innerHTML = ids.length
    ? ""
    : '<p class="sub">No symptoms chosen yet.</p>';
  for (const id of ids) {
    const sy = SYMPTOMS.find((s) => s.id === id),
      b = document.createElement("button");
    b.className = "row-btn";
    b.innerHTML = `<span class="k">${sy.name}</span><span class="v">${sy.exercise.title}</span><span class="chev">›</span>`;
    b.addEventListener("click", () => openExercise(id));
    list.appendChild(b);
  }
}
$("face-change").addEventListener("click", () => openSymptoms());
$("home-face").addEventListener("click", openFace);
/* The dev buttons (the code icon of the settings, Reset) are barely visible, full only under the mouse
 * (style.css). Once used they go back to dim (Gwen 18.12): a tap leaves
 * :hover stuck on a phone, and on a computer the mouse is still over them. They stay full while the settings are
 * open and while Reset waits for its second tap; full again once the pointer has left and comes back. */
{
  const gear = $("gear"),
    reset = $("reset-proto");
  let resetWait = null;
  // (v2 only: the other prototypes keep their hover)
  const rest = (b, on = true) =>
    b.classList.toggle("rest", on && document.body.classList.contains("track-v2"));
  for (const b of [gear, reset])
    b.addEventListener("pointerleave", (e) => {
      if (e.pointerType === "mouse") rest(b, false); // (a touch "leaves" before its click: kept)
    });
  // after the panel's own click handler (settings.js): closed → dim, open → as it is
  gear.addEventListener("click", () =>
    setTimeout(() => rest(gear, !$("debug")?.classList.contains("show"))),
  );
  reset.addEventListener("click", () =>
    setTimeout(() => {
      clearTimeout(resetWait);
      const armed = reset.textContent !== "Reset"; // "Reset? Tap again" for 3 s (main.js)
      rest(reset, !armed);
      if (armed) resetWait = setTimeout(() => rest(reset), 3000);
    }),
  );
  // the settings closed another way (D key): the code icon goes back to dim too
  document.addEventListener("keydown", (e) => {
    if (e.key === "d" && e.target.tagName !== "INPUT")
      setTimeout(() => rest(gear, !$("debug")?.classList.contains("show")));
  });
}
function closeHomeMenu() {
  $("home-menu").hidden = true;
  $("home-settings").setAttribute("aria-expanded", "false");
}
// the person's settings, top left (Gwen 18.12): a small menu (Refuge, Breathing sound, Reminders, Recalibrate);
// i = How it works
$("home-settings").addEventListener("click", (e) => {
  e.stopPropagation();
  const menu = $("home-menu");
  menu.hidden = !menu.hidden;
  $("home-settings").setAttribute("aria-expanded", String(!menu.hidden));
});
// after the tutorial (Gwen 18.12): i = only the feedback's part of How it works, the settings' "Breathing sound" =
// only its breathing step (the sound changed there); each with Close, back home
$("home-info").addEventListener("click", () =>
  openExplain(0, tutorialDone() ? 0 : null),
);
$("menu-voice").addEventListener("click", () => openExplain(1, 1));
$("menu-refuge").addEventListener("click", () => openDefine());
$("menu-reminders").addEventListener("click", () => openReminders(false));
$("menu-calibrate").addEventListener("click", () => openCalibration()); // then back home (tutorial done)
document.addEventListener("click", (e) => {
  if (!$("home-refuge").contains(e.target)) closeHomeMenu();
});
/* Tutorial (Gwen 17.12): welcome → refuge → calibration → how it works → symptoms → reminders → home.
 * How it works, in 2 steps around one live demo circle with the refuge just chosen: 1 the feedback, a calming on a
 * loop, one sign after the other (its line lit): the circle grows, colours come back, the picture gets sharp,
 * fewer, slower particles; 2 breathing to calm down, the circle alone, the ball going round the arcs on a slow breath
 * (10 s) with "Breathe in / out" and the breathing sound, chosen there. Back steps back, then to the calibration
 * (the tutorial's step before, Gwen 18.12). */
/* Step 1: one sign at a time (Gwen 17.12): Next goes to the next line, then to step 2 after the last; a tap on a
 * line shows it again. Only the shown sign plays, on a loop that starts over (EX_LOOP: it rises over 2.5 s, then
 * holds; Gwen 17.12: the jump back kept); the rest
 * stays still and clear (circle at its largest, colours, sharp, no particles, no ball), so that each effect reads
 * alone. */
const EX_LOOP = 4,
  EX_SIGNS = ["size", "color", "sharp", "part"],
  // the scale under the circle: [calm, stressed] words of each sign (Gwen 17.12)
  EX_SCALE = [
    ["Slow breathing", "Fast breathing"],
    ["Calm heart", "Racing heart"],
    ["Relaxed", "Tense"],
    ["Calm", "Stressed"],
  ];
let exStep = 0,
  exSign = 0,
  exSignT0 = 0,
  exRaf = 0,
  exOnly = null; // after the tutorial: the one step shown (0 the feedback, 1 breathing); null: both (tutorial)
// Close instead of Next where How it works ends: the last line of the feedback (i), the breathing step (settings)
const explainCloses = () =>
  exOnly === 1 || (exOnly === 0 && exSign === EX_SIGNS.length - 1);
function explainSign(i) {
  exSign = i;
  $("explain-next").textContent = explainCloses() ? "Close" : "Next";
  exSignT0 = performance.now();
  const sc = $("explain-scale");
  sc.querySelector(".scale-calm").textContent = EX_SCALE[i][0];
  sc.querySelector(".scale-stress").textContent = EX_SCALE[i][1];
  // the particles only on their own line
  if (i === 3) exFx.show(tutorialParticles() || "fireflies");
  else exFx.stop();
  $("screen-explain")
    .querySelectorAll(".explain-signs li")
    .forEach((li, j) => li.classList.toggle("on", j === i));
}
$("screen-explain")
  .querySelectorAll(".explain-signs li")
  .forEach((li, j) => {
    li.addEventListener("click", () => explainSign(j));
  });
// "Advanced info": the popup on what each sign measures; back or Close shuts it
const explainInfo = (open) => ($("explain-info").hidden = !open);
$("explain-more").addEventListener("click", () => explainInfo(true));
$("explain-info-close").addEventListener("click", () => explainInfo(false));
$("explain-info").addEventListener(
  "click",
  (e) => e.target === e.currentTarget && explainInfo(false),
);
// the refuge's picture for the demo: one's own or the game's picture, a video's thumbnail; null: none yet
let exPv = null; // How it works' picture, with its framing (fullPicture)
function explainPicture() {
  const pic = savedPicture();
  if (pic?.img) return pic.img;
  const yt = parseYouTube(store.get("yt." + MINE.id, ""));
  return yt ? `https://i.ytimg.com/vi/${yt.id}/hqdefault.jpg` : null;
}
const exFx = fxPreview("explain-fx", {
  origin: (cv) =>
    // the particles only play on the feedback step, whose circle is whole: no gaps to leave from
    circleOrigin(cv, () => $("explain-demo").querySelector(".home-arcs")),
  state: () => exLook.part,
  boost: 2, // denser, as the picture screen's preview, so that they read in the small demo
  bright: 2.2, // clearer, so that they read on the black around the circle (Gwen 18.12)
  fade: 0.25, // the extra ones go fast, within the loop's 2.5 s rise (Gwen 17.12)
});
let exLook = { size: 0.55, color: 0, sharp: 0, part: 0, open: 0 };
// the demo's look: circle scale, saturation, blur, the dark around the circle opening up (open 0 → 1)
function applyExplainLook(L) {
  exLook = L;
  const demo = $("explain-demo");
  demo.style.setProperty("--k", L.size.toFixed(3));
  demo.style.setProperty("--open", L.open.toFixed(3));
  // colours: from the app's minimum SAT0 to full (Gwen 17.12: black and white was too grey)
  demo.querySelector(".pv").style.filter =
    `saturate(${(SAT0 + (1 - SAT0) * L.color).toFixed(3)}) blur(${(WIN_BLUR * (1 - L.sharp) ** 2).toFixed(2)}px)`;
}
function explainTick(t0) {
  const tick = (now) => {
    const el = (now - t0) / 1000,
      dIn = PV_CYCLE * inRatio(),
      t = el % PV_CYCLE,
      s =
        t < dIn
          ? (inRatio() * (1 - Math.cos((Math.PI * t) / dIn))) / 2
          : inRatio() +
            ((1 - inRatio()) *
              (1 - Math.cos((Math.PI * (t - dIn)) / (PV_CYCLE - dIn)))) /
              2,
      phi = 2 * Math.PI * s,
      [x, y] = arcPt(phi),
      ball = $("explain-ball");
    ball.setAttribute("cx", x.toFixed(2));
    ball.setAttribute("cy", y.toFixed(2));
    ball.style.opacity = ballInGap(
      Math.min(phi, 2 * Math.PI - phi, Math.abs(phi - 2 * Math.PI * inRatio())),
    );
    $("explain-cues").dataset.phase = t < dIn ? "in" : "out";
    if (exStep === 1) {
      // the breathing sound with the ball, a little ahead to be heard in sync (as the picture screen's preview)
      const ts = (el + BreathVoice.lead()) % PV_CYCLE;
      BreathVoice.update(
        ts < dIn
          ? { phase: "in", u: ts / dIn }
          : { phase: "out", u: (ts - dIn) / (PV_CYCLE - dIn) },
        1,
      );
    }
    if (exStep === 0) {
      const u = ((now - exSignT0) / 1000) % EX_LOOP,
        wave = smooth(0, 2.5, u),
        k = (j) => (j === exSign ? wave : j === 3 ? 0 : 1);
      applyExplainLook({
        size: 0.55 + 0.45 * k(0),
        color: k(1),
        sharp: k(2),
        part: k(3),
        open: 0.35 * k(0),
      });
      $("explain-scale").style.setProperty("--x", wave.toFixed(3)); // stressed (left) → calm (right)
    }
    exRaf = requestAnimationFrame(tick);
  };
  exRaf = requestAnimationFrame(tick);
}
function explainShow(i) {
  exStep = i;
  const scr = $("screen-explain");
  scr.dataset.step = i;

  for (const box of scr.querySelectorAll(".explain-titles, .explain-steps"))
    [...box.children].forEach((el, j) => el.classList.toggle("on", j === i));
  if (i === 0) explainSign(0);
  if (i === 1)
    applyExplainLook({ size: 0.55, color: 0, sharp: 0, part: 0, open: 0 });
  cancelAnimationFrame(exRaf);
  explainTick(performance.now());
  if (i === 1) {
    exFx.stop();
    renderExplainVoices();
    BreathVoice.start(currentVoice());
  } else BreathVoice.stop(); // (particles: explainSign)
  $("explain-next").textContent = explainCloses() ? "Close" : "Next";
}
// the breathing sound: chosen here (voice.mine), else the picture's, else the game's, wind by default
function currentVoice() {
  return (
    store.get("voice." + MINE.id, null) ||
    (!mineGame() && savedPicture()?.voice) ||
    mineGame()?.sound ||
    "wind"
  );
}
function renderExplainVoices() {
  const box = $("explain-voices"),
    cur = currentVoice();
  box.innerHTML = "";
  for (const id of VOICES) {
    const b = document.createElement("button");
    b.className = "chip" + (id === cur ? " on" : "");
    b.textContent = id;
    b.addEventListener("click", () => {
      store.set("voice." + MINE.id, id);
      renderExplainVoices();
      BreathVoice.start(id);
    });
    box.appendChild(b);
  }
}
// step: the one it opens on (1: back from the symptoms, or the settings' breathing sound); only: see exOnly
function openExplain(step = 0, only = null) {
  exOnly = only;
  $("explain-voice-vol").value = Settings.guideVolume;
  menuMusic();
  const img = explainPicture(),
    pic = savedPicture(),
    pv = $("explain-demo").querySelector(".pv");
  exPv?.destroy();
  exPv = null;
  // a picture refuge: with its framing (fullPicture); a video refuge: its YouTube thumbnail
  if (pic?.img) exPv = fullPicture($("explain-demo"), pic, true);
  else pv.innerHTML = img ? `<img alt="" src="${img}">` : "";
  $("explain-demo").classList.toggle("no-pic", !img);
  show("screen-explain");
  // the breathing circle's arcs, with their gaps (the ball runs on them), and its cue paths (app.js drawCalArcs)
  $("explain-arc-in").setAttribute("d", $("cal-arc-in").getAttribute("d"));
  $("explain-arc-out").setAttribute("d", $("cal-arc-out").getAttribute("d"));
  $("explain-cue-in-path").setAttribute(
    "d",
    $("cal-cue-in-path").getAttribute("d"),
  );
  $("explain-cue-out-path").setAttribute(
    "d",
    $("cal-cue-out-path").getAttribute("d"),
  );
  explainShow(step);
}
function leaveExplain() {
  exPv?.destroy();
  exPv = null;
  explainInfo(false);
  cancelAnimationFrame(exRaf);
  exRaf = 0;
  exFx.stop();
  BreathVoice.stop();
}
onLeave["screen-explain"] = leaveExplain;
backTo["screen-explain"] = () => {
  if (!$("explain-info").hidden) return explainInfo(false);
  if (exStep > 0 && exOnly == null) {
    explainShow(exStep - 1);
    return explainSign(EX_SIGNS.length - 1); // back on the last line
  }
  if (exStep === 0 && exSign > 0) return explainSign(exSign - 1);
  leaveExplain();
  if (tutorialDone())
    openRefugeHome("create"); // opened again from the home (i, settings)
  else openCalibration(); // the tutorial's step before (Gwen 18.12)
};
$("explain-next").addEventListener("click", () => {
  if (exStep === 0 && exSign < EX_SIGNS.length - 1)
    return explainSign(exSign + 1); // the next line
  if (exStep < 1 && exOnly == null) return explainShow(exStep + 1);
  leaveExplain();
  if (tutorialDone())
    openRefugeHome("create"); // opened again from the home (i, settings): Close, back home
  else openSymptoms(true);
});
/* Welcome (the tutorial's first screen): black with fireflies all over (Gwen 17.12: no refuge chosen yet), then the
 * refuge choice */
const welcomeFx = fxPreview("welcome-fx", { state: () => 1 });
function openWelcome() {
  store.set("tutorialPending." + MINE.id, true); // until its end (endTutorial)
  // back to the start of the tutorial: nothing it chose is kept (Gwen 18.12)
  for (const k of ["pic.", "game."]) localStorage.removeItem("breather." + k + MINE.id);
  show("screen-welcome");
  syncWidget(); // no refuge yet (first time, Reset): the widget's plain circle
  welcomeFx.show("fireflies");
}
onLeave["screen-welcome"] = () => welcomeFx.stop();
$("welcome-next").addEventListener("click", () => openSource());
/* Demo tiles of the developer menu (settings.js, Gwen 18.12): the onboarding from scratch (as Reset), or the refuge
 * home on a day of regularity (the ?level demo link: day 1 = level 1, day 5 = level 5, a long absence = back to 0),
 * with the tutorial done and a refuge chosen (the first game's place if there is none yet). The page reloads. */
T.demo = (what) => {
  if (what === "onboarding")
    Object.keys(localStorage)
      .filter((k) => k.startsWith("breather.") && (k.includes("." + MINE.id) || k.startsWith("breather.connected.")))
      .forEach((k) => localStorage.removeItem(k));
  else {
    if (!playable(savedRefuge()) && !savedPicture())
      saveGame(WORLDS.find((w) => !(w.hidden && !w.pickOnly) && !w.custom && w.id !== "hk"));
    store.set("tutorial." + MINE.id, true);
    localStorage.removeItem("breather.tutorialPending." + MINE.id);
  }
  const level = { day1: 1, day5: 5, away: 0 }[what];
  history.replaceState(null, "", location.pathname + (level == null ? "" : "?level=" + level) + "#v2");
  location.reload();
};

/* A symptom's exercise, read over the refuge on the symptoms' dark background; "Breathe" then starts the guided
 * breathing in that refuge (the vignette opening again into the session's start), Back returns to the symptoms */
function openExercise(id) {
  const sy = SYMPTOMS.find((s) => s.id === id);
  $("ex-symptom").textContent = sy.name;
  $("ex-title").textContent = sy.exercise.title;
  $("ex-text").textContent = `${sy.exercise.text} ${EXERCISE_AFTER}`;
  $("ex-warning").textContent = EXERCISE_WARNING;
  showOverHome("exercise");
}
const inExercise = () => $("screen-refuge").classList.contains("exercise"),
  inFace = () => $("screen-refuge").classList.contains("face");
/* The phone's own back (Android: MainActivity asks this first, Gwen 18.12): the screen's Back, as its arrow; on the
 * refuge home, the menu closes, the symptoms' section and an exercise go back. Nothing to go back to (the home, the
 * welcome, a session): false, and the app goes to the background as before. v2 only. */
window.nativeBack = () => {
  if (!document.body.classList.contains("track-v2")) return false;
  if (current === "screen-refuge") {
    if (!$("home-menu").hidden) return closeHomeMenu(), true;
    if (!inExercise() && !inFace()) return false; // (its backTo would open the developers' landing)
  } else if (!backTo[current]) return false;
  backTo[current]();
  return true;
};
// "face" (the symptoms) or "exercise" over the veiled home; atOnce: already veiled (coming from another screen)
function showOverHome(which, atOnce = false) {
  const scr = $("screen-refuge"),
    other = which === "face" ? "exercise" : "face",
    el = $(which);
  // coming from another screen (back from the symptoms' change): straight to the dark background, without the
  // home's buttons, labels and circle fading out first (style.css body.veil-at-once)
  if (atOnce) {
    document.body.classList.add("veil-at-once");
    scr.classList.add("veiled-in"); // (until the home is left: style.css)
  }
  scr.classList.remove(other);
  $(other).hidden = true;
  el.hidden = false;
  el.scrollTop = 0;
  // the vignette closes first, the text comes in as it darkens (Gwen 17.12); at once when it is already dark
  el.style.transitionDelay =
    atOnce || scr.classList.contains("veiled") ? "0s" : VEIL_TEXT_DELAY_S + "s";
  void el.offsetWidth; // fades in
  scr.classList.add(which);
  veilHome();
  if (atOnce) {
    void document.body.offsetWidth; // its final look, without transitions
    document.body.classList.remove("veil-at-once");
  }
}
const VEIL_TEXT_DELAY_S = 0.5; // the vignette closes in 1 s (style.css #face-veil)
/* The dark background of the symptoms and their exercises: the home's vignette closing in around the circle
 * (#face-veil, style.css), over the refuge (its video, or the breathing screen as a picture refuge's stage) */
function veilGeometry() {
  const scr = $("screen-refuge"),
    circle = $("refuge-circle"),
    staged = circle.classList.contains("staged"),
    b = (
      staged ? $("guide") : circle.querySelector(".home-arcs")
    ).getBoundingClientRect(),
    s = scr.getBoundingClientRect(),
    v = $("face-veil").style;
  v.setProperty("--cx", (b.left + b.width / 2 - s.left).toFixed(1) + "px");
  v.setProperty("--cy", (b.top + b.height / 2 - s.top).toFixed(1) + "px");
  v.setProperty(
    "--r",
    (staged ? guideR() : homeClearR(circle)).toFixed(1) + "px",
  );
}
function veilHome() {
  const scr = $("screen-refuge");
  if (!scr.classList.contains("veiled")) veilGeometry();
  scr.classList.add("veiled");
  document.body.classList.add("home-veiled");
  $("back-btn").hidden = false;
}
// back to the home: the vignette opens again (at once when the home is left)
function unveilHome(atOnce = false) {
  const scr = $("screen-refuge"),
    veil = $("face-veil");
  if (atOnce) scr.classList.remove("veiled-in"); // the home is left: its next opening fades in again
  if (!scr.classList.contains("veiled")) return;
  if (!atOnce) veilGeometry();
  if (atOnce) veil.style.transition = "none";
  $("face").style.transitionDelay = $("exercise").style.transitionDelay = "0s"; // out with the vignette opening
  scr.classList.remove("veiled", "face", "exercise");
  document.body.classList.remove("home-veiled");
  // the texts fade out with the vignette opening (at once when the home is left)
  const hide = () => {
    if (!scr.classList.contains("veiled"))
      $("face").hidden = $("exercise").hidden = true;
  };
  if (atOnce) hide();
  else setTimeout(hide, 1200);
  if (current === "screen-refuge") $("back-btn").hidden = true;
  if (atOnce) {
    void veil.offsetWidth;
    veil.style.transition = "";
  }
}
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
// the refuge's particles all over the calibration (no circle to come out of), at a middle, quiet state;
// clearer, as How it works' demo, so that they read over the picture (Gwen 18.12)
const calFx = fxPreview("cal-fx", { state: () => 0.5, bright: 2.2 });
function openCalibration() {
  stopMenuMusic();
  show("screen-calibrate");
  calFx.show(tutorialParticles());
  $("screen-calibrate").classList.remove("ending");
  $("cal-bar").firstElementChild.style.transform = "scaleX(0)";
  Bio.probe(); // connects to SimData if it runs, for the resting values
  const c = { t0: performance.now(), samples: [], ending: false },
    refuge = playable(savedRefuge()),
    pic = !refuge && savedPicture();
  // a picture refuge (a game's place or your own): the picture, and its music softly
  if (pic) {
    const pv = fullPicture($("screen-calibrate"), pic);
    $("screen-calibrate").querySelector(".yt-cover")?.classList.add("off");
    playPicMusic();
    c.p = {
      ready: true,
      player: null,
      destroy: () => {
        pv.destroy();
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
 * (Bio.breathNow: measured with SimData, the simulation's pace otherwise); no guide, nothing to follow.
 * The arcs and cues are split as their own inhale / exhale (not the guide's 4 s / 6 s), so the ball keeps
 * the same speed on both: on the guide's arcs it ran ~1.8× faster on a short exhale (Gwen 17.12). */
/* The ball moves as in a session (app.js breathAt / step): eased along each arc (slower at the top and the
 * bottom) and through the gaps, where it fades out, instead of jumping from one arc to the next (Gwen 17.12).
 * A measured phase that changes early (SimData) is caught up quickly but smoothly, never by a jump. */
const TAU = 2 * Math.PI;
function calCircle(c) {
  let m = 0, // split drawn (rad)
    shown = null, // the ball's angle (rad)
    last = performance.now();
  const tick = (now) => {
    if (cal !== c) return;
    const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
    last = now;
    const b = Bio.breathNow(),
      share = Number.isFinite(b.inShare)
        ? Math.min(0.8, Math.max(0.2, b.inShare))
        : inRatio(),
      // ending: the arcs ease back to the guide's split, as the home draws them
      mTo = TAU * (c.ending ? inRatio() : share);
    const mNow = m && c.ending ? m + (mTo - m) * Math.min(1, dt * 3) : mTo;
    if (Math.abs(mNow - m) > 0.002) drawCalArcs((m = mNow));
    const k = m / TAU,
      ease = (1 - Math.cos(b.u * Math.PI)) / 2,
      target = TAU * (b.phase === "in" ? k * ease : k + (1 - k) * ease);
    if (shown === null) shown = target;
    else {
      let d = (((target - shown) % TAU) + TAU) % TAU; // forwards (clockwise)…
      if (d > Math.PI) d -= TAU; // …or a little back
      shown = Math.abs(d) < 0.05 ? target : shown + d * Math.min(1, dt * 6);
      shown = ((shown % TAU) + TAU) % TAU;
    }
    const [x, y] = arcPt(shown),
      ball = $("cal-ball");
    ball.setAttribute("cx", x.toFixed(2));
    ball.setAttribute("cy", y.toFixed(2));
    const gone = c.ending ? smooth(0, FADE_OUT, (now - c.endT0) / 1000) : 0; // ending: the ball fades out
    ball.style.opacity = (
      ballInGap(Math.min(shown, TAU - shown, Math.abs(shown - m))) *
      (1 - gone)
    ).toFixed(3);
    $("cal-cues").dataset.phase = b.phase; // the text along the arc under way (Gwen 17.12: guide with the text too)
    // the progress line on every frame (calTick runs only every 200 ms: the line moved by steps)
    const done = Math.min(1, (now - c.t0) / 1000 / Settings.calibS);
    $("cal-bar").firstElementChild.style.transform = `scaleX(${done.toFixed(4)})`;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
function calTick(c) {
  const t = (performance.now() - c.t0) / 1000,
    k = Math.min(1, t / Settings.calibS);
  if (picAudio && !c.p.player && !c.ending)
    picAudio.volume = Settings.muted
      ? 0
      : (CAL_VOL / 100) * Settings.musicVolume * Math.min(1, t / CAL_RISE);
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
/* No black (Gwen 17.12: too abrupt): as a session's "I feel good", the texts, the ball and the cues fade out with
 * the sound while the refuge takes the home's look (dimmer, greyer, blurred, the dark vignette around the circle,
 * create.css #screen-calibrate.ending) and the arcs go back to the guide's split; the home then opens as it was
 * left (no screen fade-in, its buttons and labels fade in: #screen-refuge.returning) */
function endCalibration(c, skipped = false) {
  c.ending = true;
  c.endT0 = performance.now();
  if (!skipped) saveBaseline(c.samples); // skipped: too short, the previous resting values stay
  const scr = $("screen-calibrate"),
    g = $("cal-guide").getBoundingClientRect(),
    ph = $("phone").getBoundingClientRect(),
    at = `${(g.left + g.width / 2 - ph.left).toFixed(1)}px ${(g.top + g.height / 2 - ph.top).toFixed(1)}px`;
  $("cal-vignette").style.background = circleVignette(
    (g.width / 300) * ARC.r,
    0,
    at,
    farD($("cal-guide")),
  ); // the home's (homeVignette)
  scr.style.setProperty("--end", FADE_OUT + "s");
  scr.classList.add("ending");
  // the tutorial: the music goes on into its menus (how it works…), no fade (Gwen 17.12)
  if (!tutorialDone() && picAudio && !c.p.player) {
    menuAudio = picAudio;
    picAudio = null;
  }
  const from = c.p.ready && c.p.player ? c.p.player.getVolume() : 0,
    picFrom = picAudio ? picAudio.volume : 0,
    t0 = performance.now();
  const fade = setInterval(() => {
    const k = Math.min(1, (performance.now() - t0) / (FADE_OUT * 1000));
    if (cal !== c) return clearInterval(fade); // left meanwhile
    if (c.p.ready && c.p.player)
      c.p.player.setVolume(Math.round(from * (1 - k)));
    if (picAudio && !c.p.player) picAudio.volume = picFrom * (1 - k);
    if (k < 1) return;
    clearInterval(fade);
    // then, in the tutorial, the symptoms to work on (Gwen 17.12: after the calibration); later the refuge home
    if (!tutorialDone()) return openExplain(); // the tutorial goes on: how it works
    const home = $("screen-refuge");
    home.classList.add("returning", "calm-return");
    openRefugeHome("create");
    requestAnimationFrame(() =>
      requestAnimationFrame(() => home.classList.remove("returning")),
    );
  }, 50);
}
function stopCalibration() {
  calFx.stop();
  if (!cal) return;
  clearInterval(cal.timer);
  cal.p.destroy();
  cal = null;
}
onLeave["screen-calibrate"] = stopCalibration;
backTo["screen-calibrate"] = () =>
  tutorialDone() ? openRefugeHome("create") : openSource();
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
/* One's own refuges (Gwen 17.12: create others, each with a name, "Your own" by default): own.mine = [{ id, name,
 * img, sound, frame, particles, voice }]; the chosen one is also pic.mine (with its ownId) */
const OWN_NAME = "Your refuge"; // (Gwen 17.12: "refuge" everywhere; was "Your own")
const escapeHtml = (t) =>
  t.replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
  );
function ownRefuges() {
  let list = store.get("own." + MINE.id, null);
  if (!list) {
    // before 17.12: one own refuge at most, the saved picture
    const p = savedPicture();
    list = p && !p.game && p.img ? [{ ...p, id: 1, name: OWN_NAME }] : [];
    if (list.length)
      store.set("pic." + MINE.id, { ...p, ownId: 1, name: OWN_NAME });
    store.set("own." + MINE.id, list);
  }
  // a name given before the rename: the new default
  return list.map((r) =>
    r.name === "Your own" ? { ...r, name: OWN_NAME } : r,
  );
}
// framing of a picture: the whole picture by default (a picture saved before framing existed has none)
// a game's picture: its subject at the circle's centre (the HQ Hollow Knight pictures, 17.12: the knight off centre)
// game pictures centred (Gwen 17.12), but City of Tears on its bench, to the left (Gwen 18.12)
const PIC_FOCUS = { hkc: { x: 0.33 } };
const picFrame = (pic) => ({ x: 0.5, y: 0.5, z: 1, ...PIC_FOCUS[pic?.game], ...pic?.frame });
// shape of a loaded picture (width / height)
const arOf = (img) => img.naturalWidth / img.naturalHeight || 16 / 9;
// a picture in a circle (refuge home, framing screen), placed as the breathing screen's circle will show it
function picturePreview(box, pic) {
  const pv = box.querySelector(".pv");
  pv.innerHTML = '<img class="pic" alt="">';
  const img = pv.firstChild;
  const p = {
    pic,
    layout: () =>
      img.naturalWidth && fitCircle(box, img, picFrame(p.pic), arOf(img)),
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
/* A picture refuge in full (a game's preview, the calibration) or in a small demo box (How it works), always with
 * the framing chosen with it (Gwen 18.12: the calibration and after showed it centred, not as when chosen).
 * In full: as the breathing screen shows it (layoutWorld), its focus point at the circle's centre; in a box
 * (inBox): its focus point at the box's centre. */
function fullPicture(box, pic, inBox = false) {
  const pv = box.querySelector(".pv");
  pv.innerHTML = '<img class="pic" alt="">';
  const img = pv.firstChild;
  const p = {
    layout: () => {
      if (!img.naturalWidth) return;
      const W = pv.clientWidth,
        H = pv.clientHeight,
        c = inBox ? { x: W / 2, y: H / 2 } : circleCenter();
      Object.assign(img.style, px(frameRect(W, H, c.x, c.y, picFrame(pic), arOf(img))));
    },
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
/* The menus (how it works, symptoms, reminders): the refuge's music goes on there (Gwen 17.12), from the
 * calibration in the tutorial; its volume in the top right quick controls (app.js: #quick shown with it) */
const MENU_VOL = 0.5, // × the music volume
  MENU_SCREENS = ["screen-explain", "screen-symptoms", "screen-reminders"];
let menuAudio = null,
  menuRaf = 0,
  menuFade = null; // { t0, from, ms }: fading out (stopMenuMusic(ms))
function menuMusic() {
  menuFade = null;
  if (!menuAudio) {
    const s = savedPicture()?.sound,
      url = s?.service === "file" ? picFileUrl : s?.url;
    if (!url) return;
    menuAudio = new Audio(url);
    menuAudio.loop = true;
    menuAudio.volume = 0;
    menuAudio.play().catch(() => {});
  }
  if (menuRaf) return;
  const tick = () => {
    if (menuAudio && menuFade) {
      const k = Math.min(1, (performance.now() - menuFade.t0) / menuFade.ms);
      menuAudio.volume = menuFade.from * (1 - k);
      if (k >= 1) return stopMenuMusic();
    } else if (menuAudio) {
      const to = Settings.muted ? 0 : MENU_VOL * Settings.musicVolume;
      menuAudio.volume = Math.min(
        1,
        Math.max(0, menuAudio.volume + (to - menuAudio.volume) * 0.04),
      );
    }
    menuRaf = requestAnimationFrame(tick);
  };
  menuRaf = requestAnimationFrame(tick);
}
function stopMenuMusic(ms = 0) {
  if (ms && menuAudio) {
    menuFade = { t0: performance.now(), from: menuAudio.volume, ms };
    return;
  }
  menuFade = null;
  cancelAnimationFrame(menuRaf);
  menuRaf = 0;
  menuAudio?.pause();
  menuAudio = null;
}
// "I feel good" back to the home: the session's music goes on there, gliding down to the home's level, instead of
// fading out and starting again (Gwen 18.12)
T.carryMusicHome = () => {
  if (!picAudio) return false;
  stopMenuMusic();
  menuAudio = picAudio;
  picAudio = null;
  menuMusic();
  return true;
};
T.menuMusicOn = (screen) => !!menuAudio && MENU_SCREENS.includes(screen);
/* Regularity (Gwen 17.12): the refuge shows more of itself as one keeps one's appointments. An appointment = one
 * reminder (reminders.mine: every day / 3× a week / once a week); it is kept by a session before the next one.
 * Each kept appointment = one level up (one per appointment), 0 → 5: the zoom goes from ×1.48 down to the framing
 * chosen (×1). A missed appointment changes nothing; 5 missed in a row = back to 0, without telling (Gwen).
 * regState.mine = { level, miss, next: the current appointment's end (ms), done: kept }.
 * Demo link: ?level=3 (0…5) before the #, e.g. /?level=5#v2: the home shows the step from level 2 to 3 each time. */
const REG_ZOOM = 1.48, // × the framing's zoom at level 0 (Gwen 18.12: the former level 2; 1.8 was too strong)
  REG_LEVELS = 5,
  REG_MISS = 5,
  REG_PERIOD = { day: 1, "3week": 7 / 3, week: 7 }, // days between appointments
  REG_ANIM = 4, // s: the zoom out when the home opens
  REG_AWAY = 30 * 60e3; // ms in the background before a return to the app counts as a new visit
// the demo link's level, read once: the address is then cleaned (Gwen 18.12), the level kept until a reload
const DEMO_LEVEL = (() => {
  const v = new URLSearchParams(location.search).get("level");
  if (v == null) return null;
  history.replaceState(null, "", location.pathname + location.hash);
  return v !== "" && !isNaN(+v) ? Math.min(REG_LEVELS, Math.max(0, Math.round(+v))) : null;
})();
let demoPlayed = false; // the demo's zoom out: once, at the first home (not again after a session)
const demoLevel = () => DEMO_LEVEL;
// the end of the first appointment: the next reminder time (one period after the reminders are set at the latest)
function regFirstEnd(now = Date.now()) {
  const r = savedReminders(),
    [h, m] = (r.time || "20:00").split(":").map(Number),
    d = new Date(now);
  d.setHours(h || 0, m || 0, 0, 0);
  while (d.getTime() <= now) d.setDate(d.getDate() + 1);
  return d.getTime() + ((REG_PERIOD[r.every] || 1) - 1) * 864e5;
}
// the state brought up to now: each appointment over without a session is a miss
function regState(now = Date.now()) {
  const P = (REG_PERIOD[savedReminders().every] || 1) * 864e5,
    st = store.get("regState." + MINE.id, null) || {
      level: 0,
      miss: 0,
      next: regFirstEnd(now),
      done: false,
    };
  const noReminder = savedReminders().every === "none";
  while (now >= st.next) {
    if (!st.done && !noReminder && ++st.miss >= REG_MISS) ((st.level = 0), (st.miss = 0));
    st.done = false;
    st.next += P;
    if (now - st.next > REG_MISS * P) st.next = now - REG_MISS * P; // a long absence: no need to count further
  }
  store.set("regState." + MINE.id, st);
  return st;
}
// reminders changed: the level stays, the appointments follow the new rhythm
T.remindersSet = () => {
  const st = regState();
  store.set("regState." + MINE.id, { ...st, next: regFirstEnd() });
};
const regLevel = () => demoLevel() ?? regState().level;
const levelZoom = (l) => 1 + (REG_ZOOM - 1) * (1 - l / REG_LEVELS);
const regTarget = () => levelZoom(regLevel());
let regAnim = null; // { from, to, t0 }
// after "I feel good", the zoom shown is kept until the next visit: the zoom out ("You come back regularly") is
// for coming back, not for the end of a session (Gwen 18.12)
let regHeld = null;
function regZoom() {
  if (!regAnim) return regHeld ?? regTarget();
  const k = Math.min(
      1,
      Math.max(0, (performance.now() - regAnim.t0) / (REG_ANIM * 1000)),
    ),
    e = k * k * (3 - 2 * k);
  if (k >= 1) regAnim = null;
  return regAnim ? regAnim.from + (regAnim.to - regAnim.from) * e : regTarget();
}
// on the home: from the zoom last shown (the demo link: always from the least regular) to today's, if it is wider
function regZoomOut() {
  if (regHeld != null) return; // back from a session: the zoom out waits for the next visit (stored zoom kept)
  const to = regTarget(),
    demo = demoLevel(),
    from =
      demo != null && !demoPlayed
        ? levelZoom(Math.max(0, demo - 1))
        : store.get("regZoom." + MINE.id, REG_ZOOM);
  if (demo != null) demoPlayed = true;
  store.set("regZoom." + MINE.id, to);
  if (!(from > to + 0.01)) return;
  regAnim = { from, to, t0: performance.now() + 600 }; // once the home is there
  // while it zooms out, only the refuge and a text saying why (Gwen 17.12); the UI comes back after (create.css)
  const body = document.body;
  body.classList.add("reg-zoom", "reg-zooming");
  const done = () => {
    body.classList.remove("reg-zooming");
    setTimeout(() => body.classList.remove("reg-zoom"), 900);
  };
  const tick = () => {
    if (current !== "screen-refuge") return ((regAnim = null), done());
    layoutWorld();
    if (regAnim) requestAnimationFrame(tick);
    else setTimeout(done, 1000); // the text stays a moment on the wide view
  };
  requestAnimationFrame(tick);
}
// a session done: the current appointment kept (one level up, once)
T.sessionDone = () => {
  regHeld ??= regZoom();
  const st = regState();
  if (!st.done)
    store.set("regState." + MINE.id, {
      ...st,
      done: true,
      miss: 0,
      level: Math.min(REG_LEVELS, st.level + 1),
    });
};
// a new visit: the app back after a while in the background (a reload also starts one)
let regHiddenAt = 0;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) return void (regHiddenAt = Date.now());
  if (regHeld == null || Date.now() - regHiddenAt < REG_AWAY) return;
  regHeld = null;
  if (current === "screen-refuge" && mode === "create" && picShown) regZoomOut();
});
// music of a picture refuge: a file chosen on the phone (kept only until the page reloads)
let picFileUrl = null,
  picAudio = null,
  picShown = null; // the breathing screen's picture: { frame } (layoutWorld)
function usePicture(pic) {
  const layer = $("world-layer");
  layer.classList.toggle("pic", !!pic);
  // the framing set on the picture screen = the one of a regular practice; zoomed in when less regular
  picShown = pic && {
    get frame() {
      const f = picFrame(pic);
      return { ...f, z: f.z * regZoom() };
    },
  };
  if (!pic) return;
  $("pic-layer").onload = layoutWorld; // its shape is known once loaded
  $("pic-layer").src = pic.img;
  // a video refuge's player may still be loaded: it must not play under the picture
  if (ytPlayer) {
    resetYt();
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
  stopMenuMusic();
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
  // "Create a refuge" ("+") always first, top left (Gwen 17.12)
  add("own new", null, "Create a refuge", false, () => {
    picDraft = {
      img: null,
      sound: NO_MUSIC, // "No music" preselected (Gwen 17.12)
      frame: null,
      particles: null,
      voice: null,
      game: null,
      name: OWN_NAME,
      ownId: null,
    };
    openPicture();
  });
  // then one's own refuges (Gwen 17.12: several, each with a name)
  for (const r of ownRefuges())
    add(
      "own",
      r.img || null,
      escapeHtml(r.name || OWN_NAME),
      !curGame && cur?.ownId === r.id,
      () => {
        picDraft = {
          img: r.img || null,
          sound: r.sound || NO_MUSIC,
          frame: picFrame(r),
          particles: r.particles ?? null,
          voice: r.voice ?? null,
          game: null,
          name: r.name || OWN_NAME,
          ownId: r.id,
        };
        openPicture();
      },
    );
  // the games, alphabetically (Gwen 18.12), after one's own refuges
  const games = WORLDS.filter(
    (w) => !((w.hidden && !w.pickOnly) || w.custom || w.id === "hk"), // City of Tears replaces the cave here
  ).sort((a, b) => a.name.localeCompare(b.name));
  for (const w of games) {
    add(
      "game",
      gamePhoto(w),
      w.name.replace(": ", "<br>"),
      curGame === w.id,
      () => pickGame(w),
    );
    box.lastElementChild.dataset.name = w.name.toLowerCase();
  }
  $("source-search").value = "";
  showYtResults("");
}
$("source-search").addEventListener("input", (e) => {
  const q = e.target.value.trim().toLowerCase();
  let found = 0;
  for (const b of $("refuge-pick").querySelectorAll(".rp.game")) {
    b.hidden = !!q && !b.dataset.name.includes(q);
    if (!b.hidden) found++;
  }
  showYtResults(found ? "" : e.target.value.trim());
});
/* No game found (Gwen 18.12): results on YouTube Music, a mock-up. "zelda" / "breath of the wild" (a double tap on
 * the field fills Gwen's search "Zelda: Breath of the Wild field"): her real search's first results. Only the first
 * one plays, its music being a local file (public/shared/audio/zelda-botw.mp3, git-ignored, put there by Gwen;
 * nothing is taken from YouTube); its link (ZELDA_LINK, a double tap on a YouTube link field) too. Another YouTube
 * link: one result, without sound. A result opens the picture screen with that music, the picture to choose there.
 * Same results in YouTube Music's search (music screen, showResults). */
const ZELDA_MP3 = "./shared/audio/zelda-botw.mp3",
  ZELDA_LINK = "https://www.youtube.com/watch?v=xGi23M_5lXg",
  ZELDA_QUERY = "Zelda: Breath of the Wild field";
// her search filtered on videos (Gwen 18.12: no playlists)
const ZELDA_RESULTS = [
  ["Field - Day (The Legend of Zelda: Breath of the Wild OST)", "Peaches Lamb • 2:46", ZELDA_MP3],
  ["Field (Day) Extended Zelda Breath of the Wild", "Lamonica Rupert • 35:25"],
  ["Sounds of Hyrule 1- Hyrule Field (Day) from Breath of the Wild", "DragonRand100 • 1:14:10"],
  ["1 Hour of Relaxing Zelda: Breath of the Wild Music", "Charles D. Hummell • 1:03:14"],
  ["Field Battle (The Legend of Zelda: Breath of the Wild OST)", "Peaches Lamb • 2:03"],
  ["Zelda Breath Of The Wild - Hyrule Field Theme", "Cutie Serena • 5:47"],
  ["Field (Heat) - The Legend of Zelda: Breath of the Wild OST", "Divine Music • 1:43"],
  ["Field (Day) - The Legend of Zelda: Breath of the Wild OST Extended", "Ghoulish • 30:32"],
  ["Zelda | Breath Of The Wild | Exploring Central Hyrule | Layered Sounds [1 Hour]", "Luna Ambience • 1:22:41"],
];
// the results for a search or a pasted link: [title, sub, url?], or [] (none)
function ytHits(q) {
  if (/zelda|breath|wild|botw/i.test(q)) return ZELDA_RESULTS;
  const link = parseYouTube(q);
  if (!link) return [];
  return link.id === parseYouTube(ZELDA_LINK).id ? [ZELDA_RESULTS[0]] : [["YouTube video", "YouTube"]];
}
function showYtResults(q) {
  const box = $("source-yt");
  box.innerHTML = "";
  box.hidden = !q;
  if (!q) return;
  const note = document.createElement("p");
  note.className = "sub";
  box.appendChild(note);
  // only with a connected account, like the music screen's services (Gwen 18.12): else its connection row, a mock
  // one that connects in place and then shows the results
  if (!store.get("connected.ytmusic", false)) {
    note.textContent = "No game found. Connect YouTube Music to search there.";
    const src = SOUND_SOURCES.find((s) => s.id === "ytmusic");
    const row = box.appendChild(
      sourceRow(src, src.note, () => {
        row.disabled = true;
        row.querySelector("small").textContent = "Connecting…";
        setTimeout(() => {
          store.set("connected.ytmusic", true);
          if ($("source-search").value.trim() === q) showYtResults(q);
        }, 1400);
      }),
    );
    return;
  }
  const hits = ytHits(q),
    zelda = hits.length && hits[0] === ZELDA_RESULTS[0];
  note.textContent = hits.length ? "No game found. On YouTube Music:" : "No game found. Paste a YouTube link.";
  for (const [title, sub, url] of hits) {
    const b = document.createElement("button");
    b.className = "row-btn track";
    b.innerHTML = `<span class="k">${escapeHtml(title)}<small>${escapeHtml(sub)}</small></span><span class="chev">›</span>`;
    b.addEventListener("click", () => {
      picDraft = {
        img: null,
        sound: { service: "ytmusic", name: "YouTube Music", item: title, url: url || null },
        frame: null,
        particles: null,
        voice: null,
        game: null,
        name: zelda ? "Zelda: Breath of the Wild" : OWN_NAME,
        ownId: null,
      };
      openPicture();
    });
    box.appendChild(b);
  }
}
// an existing refuge: first its preview (Gwen 18.12), then saved, nothing to set (its music: the game's own
// recording; its particles: its preset)
function pickGame(w) {
  openGamePreview(w);
}
/* The game's preview: the refuge in full, its music clearly audible and its particles; "Choose this refuge" saves
 * it and goes on (the tutorial's calibration, or the refuge home); back: the refuge choice */
const GP_VOL = 0.8; // × the music volume
let gpGame = null,
  gpAudio = null,
  gpPv = null; // its picture (fullPicture)
// clearer, as How it works' demo, so that they read over the whole picture (Gwen 18.12)
const gpFx = fxPreview("gp-fx", { state: () => 0.5, bright: 2.2 });
function openGamePreview(w) {
  stopMenuMusic();
  show("screen-gameprev");
  gpGame = w;
  const [game, place] = w.name.includes(": ") ? w.name.split(": ") : ["", w.name];
  $("gp-title").textContent = place;
  $("gp-game").textContent = game;
  $("gp-game").hidden = !game;
  gpPv?.destroy();
  gpPv = fullPicture($("screen-gameprev"), { img: gamePhoto(w), game: w.id });
  const fx = WORLD_PARTICLES[w.id] || "fireflies";
  gpFx.show(Settings.particles && fx !== "none" ? fx : null);
  gpAudio = new Audio(gameMusic(w).url);
  gpAudio.loop = true;
  gpAudio.volume = Settings.muted ? 0 : Math.min(1, GP_VOL * Settings.musicVolume);
  gpAudio.play().catch(() => {});
}
onLeave["screen-gameprev"] = () => {
  gpPv?.destroy();
  gpPv = null;
  gpFx.stop();
  gpAudio?.pause();
  gpAudio = null;
};
backTo["screen-gameprev"] = () => openSource();
$("gp-choose").addEventListener("click", () => {
  if (!gpGame) return;
  saveGame(gpGame);
  afterRefuge();
});
function saveGame(w) {
  store.set("pic." + MINE.id, {
    img: gamePhoto(w),
    sound: gameMusic(w),
    frame: null,
    particles: WORLD_PARTICLES[w.id] || "fireflies",
    game: w.id,
  });
  for (const k of ["yt.", "seg.", "frame."])
    localStorage.removeItem("breather." + k + MINE.id);
  store.set("game." + MINE.id, w.id);
}
/* The first time (a one-time tutorial, Gwen 17.12): refuge → how it works → calibration → symptoms → home;
 * later, back to the refuge home.
 * tutorial.mine is set once the tutorial is over (cleared by Reset) */
const tutorialDone = () => !!store.get("tutorial." + MINE.id, false);
T.inTutorial = () => (/^#(v2|create)\b/.test(location.hash) || mode === "create") && !tutorialDone(); // no quick controls during it (app.js)
function afterRefuge() {
  if (tutorialDone()) openRefugeHome("create");
  else openCalibration(); // the tutorial: calibrate first, before learning to breathe slowly (Gwen 17.12)
}
function endTutorial() {
  store.set("tutorial." + MINE.id, true);
  localStorage.removeItem("breather.tutorialPending." + MINE.id);
  openRefugeHome("create");
}
// in the tutorial, back to its welcome, not to the home (Gwen 18.12)
backTo["screen-source"] = () => (tutorialDone() ? openRefugeHome("create") : openWelcome());
/* Skip, top right, on the tutorial's steps after the calibration (Gwen 18.12): straight to the home.
 * Also during the calibration, in the tutorial or not (Gwen 18.12): it ends at once, with the usual soft
 * ending, and goes on as it would have (the tutorial's how it works, or the refuge home) */
T.skipOn = (screen) =>
  screen === "screen-calibrate" ||
  (T.inTutorial() && ["screen-explain", "screen-symptoms", "screen-reminders"].includes(screen));
// Reset also on the tutorial's welcome, the calibration and the tutorial's steps after it (Gwen 18.12), at the
// bottom left (app.js show)
T.resetOn = (screen) =>
  screen === "screen-welcome" ||
  screen === "screen-calibrate" ||
  (T.inTutorial() && ["screen-explain", "screen-symptoms", "screen-reminders"].includes(screen));
$("tuto-skip").addEventListener("click", () => {
  if (!cal) return endTutorial();
  $("tuto-skip").hidden = true; // shown again by the next screen if it has one
  if (!cal.ending) endCalibration(cal, true);
});
/* A preselected game: the refuge is that game's video (excerpt, framing), its guide sound and particles */
const mineGame = () =>
  WORLDS.find(
    (w) => w.id === store.get("game." + MINE.id, null) && !w.custom,
  ) || null;
const PARTICLE_NAMES = {
  orbs: "glowing orbs",
  rain: "rain",
  leaves: "flying leaves",
  sparks: "fire sparks",
  snow: "snow",
  bubbles: "plankton bubbles",
  fireflies: "fireflies",
};
function openGamePick() {
  show("screen-gamepick");
  const box = $("gamepick");
  box.innerHTML = "";
  for (const w of WORLDS) {
    if ((w.hidden && !w.pickOnly) || w.custom || w.id === "hk") continue; // City of Tears replaces the cave here
    const b = document.createElement("button");
    // the selected game: as saved (its particles, framing and music may have been changed)
    const saved =
      mineGame()?.id === w.id && savedPicture()?.game === w.id
        ? savedPicture()
        : null;
    const parts = saved
      ? picParticles(saved)
      : WORLD_PARTICLES[w.id] || "fireflies";
    b.className = "gp" + (mineGame()?.id === w.id ? " selected" : "");
    b.innerHTML = `<img alt="" src="${gamePhoto(w)}"><span class="name">${w.name}<small>${parts === "none" ? "no particles" : PARTICLE_NAMES[parts]}</small></span>`;
    // a game = a photo of its place + its particles (changeable) + music, on the picture screen
    b.addEventListener("click", () => {
      picDraft = {
        img: gamePhoto(w),
        sound: saved?.sound ||
          GAME_MUSIC[w.id] || {
            service: "builtin",
            name: "Calm sounds",
            item: "Soft wind",
          },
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
// music preset for a game (mock Spotify; City of Tears plays its local recording)
const GAME_MUSIC = {
  hkc: {
    service: "spotify",
    name: "Spotify",
    item: "City of Tears",
    url: "./shared/audio/hk-city.mp3",
  },
};
// an existing refuge's music: the sound of its game's local recording (public/videos, git-ignored)
const gameMusic = (w) =>
  w.id === "hkc"
    ? {
        service: "game",
        name: "Game",
        item: "City of Tears",
        url: "./shared/audio/hk-city.mp3",
      }
    : {
        service: "game",
        name: "Game",
        item: w.name,
        url: `./shared/audio/${w.id}.mp3`,
      };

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
  circle.setAttribute(
    "aria-label",
    has ? "Choose another picture" : "Choose a picture",
  );
  // the framing set here is the one of a regular practice: less regular, the refuge is shown closer (regZoom)
  $("pic-hint").textContent = has
    ? "Frame it as you will see it when you come regularly: drag, pinch to zoom, tap to change it"
    : "Choose a large picture, ideally 3000 px wide or more: the more regularly you come, the more of it you see";
  if (has) {
    const p = (picPv = picturePreview(circle, {
      img: picDraft.img,
      frame: picDraft.frame,
    }));
    // its shape is known once loaded: the framing then stays within what the picture allows
    circle
      .querySelector("img")
      .addEventListener(
        "load",
        () => p === picPv && applyPicFrame(picFrame(picDraft)),
      );
  }
  $("pic-name").hidden = !!picDraft.game; // a name for one's own refuges only
  $("pic-voice-pick").hidden = !tutorialDone(); // the breathing sound: chosen in How it works the first time (Gwen 17.12)
  $("pic-name").value = picDraft.name || OWN_NAME;
  const s = picDraft.sound;
  $("pic-sound").querySelector(".v").textContent = s
    ? s.item
      ? `${s.item} · ${s.name}`
      : s.name
    : "Choose";
  $("pic-save").disabled = !(picDraft.img && picDraft.sound);
  renderPicParticles();
  renderPicVoices();
  renderPicVolumes();
  picMusic(); // heard as soon as it is chosen (Gwen 17.12), with or without the preview
}
// particle choice under the picture: preset by the game (fireflies for a photo of one's own), can be changed.
// Short names on the chips (they all fit, wrapped): the preview over the picture shows what they are.
const PARTICLE_CHIPS = {
  orbs: "orbs",
  leaves: "leaves",
  sparks: "sparks",
  bubbles: "bubbles",
};
// a picture's particles ({ particles, game }): picked under it, else its game's preset, else fireflies
// the refuge just chosen in the tutorial: its own particles (the current world may not be "mine" yet)
function tutorialParticles() {
  const pic = savedPicture();
  if (!pic || !Settings.particles) return refugeParticles(true);
  const s = picParticles(pic);
  return s === "none" ? null : s;
}
function picParticles(pic) {
  return (
    pic.particles || (pic.game && WORLD_PARTICLES[pic.game]) || "fireflies"
  );
}
function renderPicParticles() {
  const box = $("pic-particles");
  $("pic-pick").hidden = false; // also before a picture is chosen (Gwen 17.12)
  box.innerHTML = "";
  const cur = picParticles(picDraft);
  for (const id of [...PARTICLE_STYLES, "none"]) {
    const b = document.createElement("button");
    b.className = "chip" + (id === cur ? " on" : "");
    b.textContent =
      id === "none" ? "none" : PARTICLE_CHIPS[id] || PARTICLE_NAMES[id];
    b.title = id === "none" ? "No particles" : PARTICLE_NAMES[id];
    b.addEventListener("click", () => {
      picDraft.particles = id;
      renderPicParticles();
    });
    box.appendChild(b);
  }
  picFx.show(cur !== "none" ? cur : null);
}
/* Breathing sound of one's own refuge (the guide's, src/ambience.js PRESETS): wind by default.
 * The preview (play / pause in the circle once a picture is set): the guide's ball goes round the arcs over a
 * slow breath (10 s, split as the arcs), with the chosen breathing sound and the chosen music, so that both can
 * be heard together and set with their volume bars. Tapping a breathing sound starts it too. */
const VOICES = [
  "wind",
  "cave",
  "spring",
  "dusk",
  "meadow",
  "campfire",
  "snow",
  "forest",
  "reef",
  "aurora",
];
const PV_CYCLE = 10, // s per breath in the preview (4 s in / 6 s out with the default guide)
  PV_MUSIC = 0.6, // the music's level in the preview (× its volume): halfway through a session's rise
  PV_MUSIC_RISE = 4; // s: the music comes in slowly, after the breathing sound (no sudden entry)
let voicePv = 0, // rAF of the preview (0: stopped)
  pvAudio = null, // the music playing on the picture screen
  pvMusicUrl = null,
  pvMusicRaf = 0;
// the chosen music, as soon as it is loaded: comes in over PV_MUSIC_RISE, then at its preview level
function picMusic() {
  const s = picDraft.sound,
    url = s?.service === "file" ? picFileUrl : s?.url || null;
  if (url && url === pvMusicUrl && pvAudio) return;
  stopPicMusic();
  if (!url) return;
  pvAudio = picMusicAudio(s);
  pvMusicUrl = url;
  const t0 = performance.now();
  const tick = (now) => {
    if (pvAudio)
      pvAudio.volume = Settings.muted
        ? 0
        : PV_MUSIC *
          Settings.musicVolume *
          smooth(0, PV_MUSIC_RISE, (now - t0) / 1000);
    pvMusicRaf = requestAnimationFrame(tick);
  };
  pvMusicRaf = requestAnimationFrame(tick);
}
function stopPicMusic() {
  cancelAnimationFrame(pvMusicRaf);
  pvMusicRaf = 0;
  pvAudio?.pause();
  pvAudio = null;
  pvMusicUrl = null;
}
function playVoice(name) {
  stopVoice();
  BreathVoice.start(name);
  picMusic();
  const t0 = performance.now(),
    ball = $("pic-ball");
  const tick = (now) => {
    const el = (now - t0) / 1000,
      dIn = PV_CYCLE * inRatio();
    // the sound a little ahead of the ball, to be heard in sync with it
    const ts = (el + BreathVoice.lead()) % PV_CYCLE;
    BreathVoice.update(
      ts < dIn
        ? { phase: "in", u: ts / dIn }
        : { phase: "out", u: (ts - dIn) / (PV_CYCLE - dIn) },
      1,
    );
    // the ball as on the breathing screen: eased on each arc, gone into the gaps
    const t = el % PV_CYCLE,
      s =
        t < dIn
          ? (inRatio() * (1 - Math.cos((Math.PI * t) / dIn))) / 2
          : inRatio() +
            ((1 - inRatio()) *
              (1 - Math.cos((Math.PI * (t - dIn)) / (PV_CYCLE - dIn)))) /
              2,
      phi = 2 * Math.PI * s,
      [x, y] = arcPt(phi);
    ball.setAttribute("cx", x.toFixed(2));
    ball.setAttribute("cy", y.toFixed(2));
    ball.style.opacity = ballInGap(
      Math.min(phi, 2 * Math.PI - phi, Math.abs(phi - 2 * Math.PI * inRatio())),
    );
    voicePv = requestAnimationFrame(tick);
  };
  voicePv = requestAnimationFrame(tick);
  $("screen-picture").classList.add("playing");
  $("pic-play").title = "Pause";
  $("pic-play").setAttribute("aria-label", "Pause the preview");
}
function stopVoice() {
  if (voicePv) {
    cancelAnimationFrame(voicePv);
    voicePv = 0;
    BreathVoice.stop();
  }
  $("screen-picture").classList.remove("playing");
  $("pic-play").title = "Play";
  $("pic-play").setAttribute("aria-label", "Play the preview");
}
// the music of a draft (a file from the phone, or the demo's City of Tears); other picks: no sound
function picMusicAudio(s) {
  const url = s?.service === "file" ? picFileUrl : s?.url;
  if (!url) return null;
  const a = new Audio(url);
  a.loop = true;
  a.volume = 0;
  a.play().catch(() => {});
  return a;
}
$("pic-play").addEventListener("click", () => {
  if (!voicePv) return playVoice(picDraft.voice || "wind");
  stopVoice();
  stopPicMusic(); // pause: silence
});
/* the volume bars: the settings panel's own sliders (guide-vol, music-vol), so that both stay in step with it
 * and with the breathing screen's quick controls */
for (const [id, panelId] of [
  ["pic-voice-vol", "guide-vol"],
  ["explain-voice-vol", "guide-vol"], // How it works: the breathing sound's volume (Gwen 17.12)
  ["pic-music-vol", "music-vol"],
]) {
  const slider = $(id);
  slider.addEventListener("input", () => {
    const inp = Settings.el?.querySelector("#" + panelId);
    if (!inp) return;
    inp.value = slider.value;
    inp.dispatchEvent(new Event("input"));
    if (+slider.value > 0 && Settings.muted) Settings.setMuted(false);
  });
}
function renderPicVolumes() {
  $("pic-voice-vol").value = Settings.guideVolume;
  $("pic-music-vol").value = Settings.musicVolume;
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
      if (picDraft.img) playVoice(id); // the preview needs the picture (its play / pause is in the circle)
    });
    box.appendChild(b);
  }
}
// the same animation as on the home and the breathing screen (out of the circle's line, rain and snow sliding
// around it), at a neutral intensity (Gwen 18.12): a middle state, whatever the person's, and no boost
const picFx = fxPreview("pic-fx", {
  // the circle itself (its arcs are hidden while it is empty): radius = half its width
  origin: (cv) => circleOrigin(cv, () => $("pic-circle"), 0.5, () => GAP),
  state: () => 0.5,
});
onLeave["screen-picture"] = () => {
  picPv?.destroy();
  picPv = null;
  picFx.stop();
  stopVoice();
  stopPicMusic();
};
backTo["screen-picture"] = () => openSource();
const picAr = () => arOf($("pic-circle").querySelector("img") || {});
function applyPicFrame(f) {
  picDraft.frame = clampFrame({ x: f.x, y: f.y, z: f.z }, picAr());
  picPv.pic.frame = picDraft.frame;
  picPv.layout();
}
framingGestures($("screen-picture"), {
  active: () =>
    !!(
      picPv &&
      picDraft?.frame &&
      $("pic-circle").querySelector("img")?.naturalWidth
    ),
  get: () => picDraft.frame,
  apply: applyPicFrame,
  ar: picAr,
  circle: $("pic-circle"),
  skip: "#pic-controls, #pic-pick, #pic-play, #pic-save, #back-btn",
  onTap: () => $("pic-file").click(),
});
$("pic-circle").addEventListener("keydown", (e) => {
  if (e.target !== e.currentTarget) return; // (the play / pause button inside it)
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
$("pic-name").addEventListener(
  "input",
  (e) => (picDraft.name = e.target.value),
);
$("pic-save").addEventListener("click", () => {
  if (!picDraft.game) {
    // one's own: added to the list, or the one being edited updated
    picDraft.name = (picDraft.name || "").trim() || OWN_NAME;
    const list = ownRefuges(),
      { game, ...r } = picDraft;
    if (picDraft.ownId == null)
      picDraft.ownId = Math.max(0, ...list.map((x) => x.id)) + 1;
    const i = list.findIndex((x) => x.id === picDraft.ownId),
      entry = { ...r, id: picDraft.ownId };
    if (i < 0) list.push(entry);
    else list[i] = entry;
    store.set("own." + MINE.id, list);
  }
  store.set("pic." + MINE.id, picDraft);
  // its breathing sound wins over one chosen before (a game's photo: the game's sound)
  if (picDraft.voice && !picDraft.game)
    store.set("voice." + MINE.id, picDraft.voice);
  else localStorage.removeItem("breather.voice." + MINE.id);
  // a picture refuge replaces a video one
  for (const k of ["yt.", "seg.", "frame.", "game."])
    localStorage.removeItem("breather." + k + MINE.id);
  if (picDraft.game) store.set("game." + MINE.id, picDraft.game); // a game's photo keeps the game's guide sound
  afterRefuge();
});

/* Music sources. Streaming: an account to connect (mock-up). Others work without an account. */
// order (Gwen 17.12): no music (the default), calm sounds, a file, then 3 streaming apps
const SOUND_SOURCES = [
  { id: "none", name: "No music", note: "Only the breathing sound" },
  {
    id: "builtin",
    name: "Ambient sounds",
    note: "Recorded in the games, no account needed",
  },
  { id: "file", name: "A file on this phone", note: "MP3, M4A, WAV…" },
  {
    id: "spotify",
    name: "Spotify",
    note: "Connect your account",
    account: true,
  },
  {
    id: "apple",
    name: "Apple Music",
    note: "Connect your account",
    account: true,
  },
  {
    id: "ytmusic",
    name: "YouTube Music",
    note: "Connect your account",
    account: true,
  },
];
const NO_MUSIC = { service: "none", name: "No music", item: null };
// "Ambient sounds": the games' ambiences without music (Gwen 17.12), with where they come from
const AMBIENT_SOUNDS = [
  ["hks", "Hot spring", "Hollow Knight, Deepnest"],
  ["hk-cliffs", "Wind on the cliffs", "Hollow Knight, Howling Cliffs"],
  ["tld", "Stove in the cabin", "The Long Dark"],
  ["sn", "Reef", "Subnautica"],
];
// mock search once an account is "connected" (double tap on the field: "hollow knight", main.js fillDemo).
// Only City of Tears plays: the local City of Tears recording (public/shared/audio/hk-city.mp3, git-ignored)
const MOCK_TRACKS = [
  ["Hollow Knight", "1:36"],
  ["City of Tears", "2:58", "./shared/audio/hk-city.mp3"],
  ["Mantis Lords", "1:45"],
  ["Greenpath", "3:37"],
  ["Dirtmouth", "1:55"],
  ["Enter Hallownest", "1:29"],
  ["Reflection", "1:39"],
  ["Hive Knight", "2:02"],
];
const initial = (n) => n[0];
// a row of the music screen: the source's line mark (icons.js), else its initial
function sourceRow(src, sub, onClick) {
  const b = document.createElement("button");
  b.className = "row-btn";
  b.innerHTML = `<span class="badge">${SOURCE_ICONS[src.id] || initial(src.name)}</span><span class="k">${src.name}<small>${sub}</small></span><span class="chev">›</span>`;
  b.addEventListener("click", onClick);
  return b;
}
function openSound() {
  show("screen-sound");
  ambientOpen = false;
  $("sound-title").textContent = "Music";
  $("sound-sub").textContent = "It starts softly and rises as you calm down";
  const list = $("sound-list");
  list.innerHTML = "";
  for (const src of SOUND_SOURCES) {
    const connected = src.account && store.get("connected." + src.id, false);
    const sub = connected ? "Connected" : src.note;
    const row = list.appendChild(
      sourceRow(src, sub, () => {
        if (src.account) return openConnect(src);
        if (src.id === "file") return $("sound-file").click();
        if (src.id === "builtin") return openAmbient();
        picDraft.sound = {
          service: src.id,
          name: src.name,
          item: src.item || null,
        };
        openPicture();
      }),
    );
    row.classList.toggle(
      "selected",
      (picDraft.sound?.service || "none") === src.id,
    );
  }
}
// the ambient sounds' list, in the same screen
let ambientOpen = false;
function openAmbient() {
  ambientOpen = true;
  $("sound-title").textContent = "Ambient sounds";
  $("sound-sub").textContent = "Recorded in the games";
  const list = $("sound-list");
  list.innerHTML = "";
  for (const [id, name, from] of AMBIENT_SOUNDS) {
    const row = list.appendChild(
      sourceRow({ id: "builtin", name }, from, () => {
        picDraft.sound = {
          service: "builtin",
          name: "Ambient sounds",
          item: name,
          url: `./shared/audio/${id}.mp3`,
        };
        openPicture();
      }),
    );
    row.classList.toggle("selected", picDraft.sound?.item === name);
  }
}
backTo["screen-sound"] = () => (ambientOpen ? openSound() : openPicture());
$("sound-file").addEventListener("change", (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  if (picFileUrl) URL.revokeObjectURL(picFileUrl);
  picFileUrl = URL.createObjectURL(f);
  picDraft.sound = {
    service: "file",
    name: "File",
    item: f.name.replace(/\.[^.]+$/, ""),
  };
  openPicture();
});

let connecting = null;
function openConnect(src) {
  show("screen-connect");
  clearTimeout(connecting);
  const connected = store.get("connected." + src.id, false);
  $("connect-badge").innerHTML = SOURCE_ICONS[src.id] || initial(src.name);
  $("connect-title").textContent = connected
    ? src.name
    : `Connect your ${src.name} account`;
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
  // YouTube Music: a YouTube link can be pasted too (Gwen 18.12)
  $("connect-url-box").hidden = !connected || src.id !== "ytmusic";
  $("connect-url").value = "";
  $("screen-connect").classList.toggle("searching", connected);
  showResults("");
}
let connectSrc = null;
// results of the mock search: the Hollow Knight soundtrack for "hollow" / "knight" / a track's name
function showResults(q) {
  const list = $("connect-list"),
    raw = q.trim(); // (a link's id is case-sensitive)
  q = raw.toLowerCase();
  list.innerHTML = "";
  list.hidden = !q;
  if (!q) return;
  // YouTube Music: the Zelda mock-up or a pasted link (Gwen 18.12)
  const yt = connectSrc.id === "ytmusic" ? ytHits(raw) : [];
  if (yt.length) {
    for (const [title, sub, url] of yt) {
      const b = document.createElement("button");
      b.className = "row-btn track";
      b.innerHTML = `<span class="k">${escapeHtml(title)}<small>${escapeHtml(sub)}</small></span>`;
      b.addEventListener("click", () => {
        picDraft.sound = { service: "ytmusic", name: "YouTube Music", item: title, url: url || null };
        openPicture();
      });
      list.appendChild(b);
    }
    return;
  }
  const hits = MOCK_TRACKS.filter(
    ([t]) => /hollow|knight|larkin/.test(q) || t.toLowerCase().includes(q),
  );
  if (!hits.length) {
    list.innerHTML = '<p class="sub">No results</p>';
    return;
  }
  hits.forEach(([title, dur, url], i) => {
    const b = document.createElement("button");
    b.className = "row-btn track";
    b.innerHTML = `<span class="n">${i + 1}</span><span class="k">${title}<small>Christopher Larkin</small></span><span class="dur">${dur}</span>`;
    b.addEventListener("click", () => {
      picDraft.sound = {
        service: connectSrc.id,
        name: connectSrc.name,
        item: title,
        url: url || null,
      };
      openPicture();
    });
    list.appendChild(b);
  });
}
$("connect-search").addEventListener("input", (e) =>
  showResults(e.target.value),
);
$("connect-url").addEventListener("input", (e) => showResults(e.target.value));
onLeave["screen-connect"] = () => clearTimeout(connecting);
backTo["screen-connect"] = openSound;

// demo shortcut: a double-click on a YouTube link field fills it with Gwen's video
const DEMO_URL =
  "https://www.youtube.com/watch?v=GexxCkuNY9U&list=RDGexxCkuNY9U";
const demoField = (e) =>
  e.target.closest?.("#define-url, input.url, #connect-search, #connect-url, #source-search");
let filledAt = 0;
function fillDemo(inp) {
  if (performance.now() - filledAt < 600) return; // a double tap that also fires dblclick: filled once
  filledAt = performance.now();
  inp.value =
    inp.id === "connect-search"
      ? connectSrc?.id === "ytmusic"
        ? ZELDA_QUERY // (mock YouTube Music results, Gwen 18.12)
        : "hollow knight" // (mock music search)
      : inp.id === "source-search"
        ? ZELDA_QUERY
        : inp.id === "connect-url"
          ? ZELDA_LINK // her music (Gwen 18.12)
          : DEMO_URL;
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
  if (
    inp &&
    lastTap?.inp === inp &&
    t - lastTap.t < 400 &&
    Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 40
  ) {
    lastTap = null;
    return fillDemo(inp); // (setting the value also drops the word the double tap selected)
  }
  lastTap = inp ? { inp, t, x: e.clientX, y: e.clientY } : null;
});

// for the shared app shell (src/shared/app.js)
Object.assign(T, {
  homeLevel,
  homeLook,
  openRefugeHome,
  savedRefuge,
  playable,
  savedPicture,
  showHomeParticles,
  circleOrigin,
  mineGame,
  picParticles,
  playPicMusic,
  usePicture,
  homeVignette,
  arOf,
});
Object.defineProperties(T, {
  picAudio: { get: () => picAudio },
  picShown: { get: () => picShown },
});

/* Android home screen widget (android/…/BreatheWidget.java, WidgetPlugin.java), "Go to my refuge": the tutorial
 * not done yet → its welcome (left as it is if it is already open); done → the refuge home, its "Start breathing"
 * (the session is not started). Already breathing: nothing changes */
function breatheFromWidget() {
  if (current === "screen-breathe") return;
  if (!tutorialDone()) {
    if (!T.inTutorial() || current === "screen-home") openRefugeHome("create"); // → openWelcome
    return;
  }
  openRefugeHome("create");
}
const Widget = Capacitor.isNativePlatform() ? registerPlugin("Widget") : null;
Widget?.addListener("breathe", breatheFromWidget);
/* The widget shows the chosen refuge as the home's circle: framed as there (fitCircle), the circle's diameter
 * 2 × WIDGET_RING of the widget's square (BreatheWidget.RING), the refuge going on around it (the widget fades
 * it out); with its particle preset (a neutral loop there). Sent as a JPEG when the home opens and the refuge
 * changed; none: the widget's plain circle. A video refuge: its YouTube thumbnail (none if YouTube refuses it
 * to a canvas) */
const WIDGET_PX = 400,
  WIDGET_RING = 0.36;
let widgetKey = null;
function syncWidget() {
  if (!Widget) return;
  const pic = savedPicture(),
    yt = !pic && playable(savedRefuge()),
    src = pic?.img || (yt && `https://i.ytimg.com/vi/${yt.id}/mqdefault.jpg`),
    f = pic ? picFrame(pic) : yt && { x: yt.x, y: yt.y, z: yt.z },
    particles = pic ? picParticles(pic) : "fireflies",
    key = src ? src + JSON.stringify(f) + particles : "";
  if (key === widgetKey) return;
  widgetKey = key;
  const send = (image) =>
    Widget.setRefuge({ image, particles }).catch(() => (widgetKey = null));
  if (!src) return send(null);
  const img = new Image();
  if (/^https?:/.test(src)) img.crossOrigin = "anonymous";
  img.onload = () => {
    if (widgetKey !== key) return; // changed meanwhile
    const cv = document.createElement("canvas"),
      d = 2 * WIDGET_RING * WIDGET_PX, // the circle in the square
      st = {};
    cv.width = cv.height = WIDGET_PX;
    fitCircle({ clientWidth: d }, { style: st }, f, pic ? arOf(img) : 16 / 9);
    const [l, t, w, h] = [st.left, st.top, st.width, st.height].map(parseFloat);
    if (![l, t, w, h].every(isFinite)) return (widgetKey = null); // no layout yet: next time
    const g = cv.getContext("2d");
    g.fillStyle = "#000"; // beyond the picture, if the square goes past it
    g.fillRect(0, 0, WIDGET_PX, WIDGET_PX);
    g.drawImage(img, l + (WIDGET_PX - d) / 2, t + (WIDGET_PX - d) / 2, w, h);
    let image;
    try {
      image = cv.toDataURL("image/jpeg", 0.9).split(",")[1];
    } catch {
      return send(null); // a picture refused to the canvas: the widget's plain circle
    }
    send(image);
  };
  img.onerror = () => send(null);
  img.src = src;
}

export { openRefugeHome };
