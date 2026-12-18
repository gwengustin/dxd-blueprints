/* Biodata → calm and progress, the same everywhere (refuges' breathing screen, game page).
 * Source: SimData (WebSocket, watch data only, no EEG), the simulation of SimData's panic scenario when it is
 * not running, or a manual value (settings panel).
 * - calm: current smoothed state (can drop) → presence of the guide
 * - stab: progress, only ever rises → refuge, light and music: what is gained stays (positive feedback only)
 * Every rule and constant is listed in the README ("Rules"). */
import { Capacitor } from "@capacitor/core";
import { store } from "./store.js";

// SimData runs on the PC: in a browser, the machine that serves the page (also from the phone, via
// http://PC-IP:5180); in the Android app, the PC that built it (__LAN_HOST__, see vite.config.js)
const simHost = Capacitor.isNativePlatform()
  ? __LAN_HOST__
  : location.hostname || "localhost";
let wsUrl = store.get("ws", `ws://${simHost}:8081`),
  manual = 1, // manual source: the settings' Calm slider (starts calm, lowered by hand)
  active = false; // a session is running: SimData reconnects if it drops

/* ---------- Measured breathing (SimData respiration.phase) ---------- */
const meas = {
  cycle: null,
  ratio: null,
  inStart: null,
  outStart: null,
  phase: null,
};

const simUser = { cycle: 4, ratio: 0.45 }; // simulated breathing, set by the simulation scenario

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
// where the person is in their breath right now: phase "in" / "out" and u 0 → 1 through it (measured from
// SimData's respiration phase; the simulation's pace otherwise), and inShare: the inhale's share of their cycle
// (the calibration's arcs follow it). For the calibration's circle.
function breathNow() {
  const now = performance.now(),
    ub = userBreath(),
    inShare = 1 - ub.ratio,
    dIn = ub.cycle * inShare,
    dOut = ub.cycle * ub.ratio;
  if (ub.real && meas.phase) {
    const t0 = meas.phase === "in" ? meas.inStart : meas.outStart;
    return { phase: meas.phase, u: Math.min(1, (now - t0) / 1000 / (meas.phase === "in" ? dIn : dOut)), inShare };
  }
  const t = (now / 1000) % ub.cycle;
  return t < dIn ? { phase: "in", u: t / dIn, inShare } : { phase: "out", u: (t - dIn) / dOut, inShare };
}
const userBreath = () =>
  simdataLive() && meas.cycle
    ? { cycle: meas.cycle, ratio: meas.ratio, real: true }
    : { ...simUser, real: false };

/* ---------- Biodata → stabilisation ---------- */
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
    ws = new WebSocket(wsUrl.trim());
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
      if (src === "simdata" && active) connectSimData();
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
/* ---------- Simulation (no SimData) ----------
 * Same course as SimData's playlist panic_attack_recovery (datastreamer/assets/playlists): 5 phases,
 * keyframes every 5 s averaged from its recordings panic_1…5 (movement frames left out).
 * The whole course is stretched to the chosen length; each phase keeps its share of it.
 * Its values go through exactly the same rules as SimData's. */
const SIM_PHASES = [
  { name: "rising anxiety", s: 30 },
  { name: "panic peak", s: 45 },
  { name: "guided breathing", s: 60 },
  { name: "back to calm", s: 45 },
  { name: "stable calm", s: 60 },
];
const SIM_LEN = 240; // s, length of the SimData scenario
// [t s, HRV coherence, RMSSD ms, bpm, tonic EDA µS, phasic EDA µS, breaths/min, skin °C]
const SIM_KEYS = [
  [0, 0.32, 35, 81, 5.03, 0.0, 15.1, 32.6],
  [5, 0.29, 33, 84, 5.28, 0.12, 15.8, 32.6],
  [10, 0.27, 30, 85, 5.76, 0.04, 16.9, 32.5],
  [15, 0.22, 28, 90, 6.05, 0.08, 17.7, 32.3],
  [20, 0.22, 27, 93, 6.55, 0.28, 20.7, 32.3],
  [25, 0.21, 25, 103, 7.74, 0.45, 24.1, 32.3],
  [30, 0.18, 20, 111, 9.29, 0.33, 25.6, 32.2],
  [35, 0.16, 16, 116, 10.84, 0.35, 27.2, 32.1],
  [40, 0.14, 14, 119, 12.02, 0.79, 27.7, 32.0],
  [45, 0.12, 13, 124, 12.5, 1.11, 28.1, 31.8],
  [50, 0.1, 13, 126, 12.57, 1.34, 28.9, 31.7],
  [55, 0.13, 14, 126, 12.76, 1.93, 29.1, 31.6],
  [60, 0.11, 13, 123, 12.87, 1.37, 28.1, 31.6],
  [65, 0.1, 13, 121, 13.07, 1.3, 26.6, 31.6],
  [70, 0.11, 12, 122, 13.26, 1.36, 28.9, 31.6],
  [75, 0.12, 12, 124, 13.39, 1.18, 27.7, 31.6],
  [80, 0.12, 11, 120, 13.44, 1.21, 24.8, 31.6],
  [85, 0.17, 13, 114, 13.33, 0.99, 22.8, 31.5],
  [90, 0.22, 17, 109, 13.07, 0.88, 19.6, 31.5],
  [95, 0.23, 19, 107, 12.76, 1.13, 15.2, 31.5],
  [100, 0.25, 20, 107, 12.36, 0.61, 12.1, 31.5],
  [105, 0.28, 21, 104, 12.11, 0.39, 10.7, 31.5],
  [110, 0.33, 24, 98, 12.01, 0.23, 8.4, 31.5],
  [115, 0.4, 28, 97, 11.97, 0.1, 7.0, 31.6],
  [120, 0.45, 32, 88, 11.85, 0.26, 6.5, 31.6],
  [125, 0.49, 35, 89, 11.65, 0.1, 6.0, 31.7],
  [130, 0.51, 36, 84, 11.4, 0.26, 6.0, 31.8],
  [135, 0.55, 38, 87, 11.11, 0.12, 6.0, 31.8],
  [140, 0.59, 38, 81, 10.8, 0.09, 6.0, 31.9],
  [145, 0.62, 40, 85, 10.48, 0.2, 6.0, 32.0],
  [150, 0.67, 43, 77, 10.18, 0.06, 6.0, 32.1],
  [155, 0.7, 46, 81, 9.91, 0.02, 6.0, 32.1],
  [160, 0.71, 50, 73, 9.69, 0.0, 6.0, 32.2],
  [165, 0.73, 51, 78, 9.54, 0.06, 6.0, 32.2],
  [170, 0.73, 52, 71, 9.47, 0.14, 6.0, 32.2],
  [175, 0.77, 53, 77, 9.44, 0.04, 6.0, 32.2],
  [180, 0.8, 53, 70, 9.37, 0.01, 6.0, 32.2],
  [185, 0.8, 53, 76, 9.27, 0.0, 6.0, 32.2],
  [190, 0.8, 54, 70, 9.15, 0.03, 6.0, 32.3],
  [195, 0.81, 54, 79, 9.03, 0.17, 6.0, 32.3],
  [200, 0.83, 54, 69, 8.87, 0.13, 6.0, 32.4],
  [205, 0.83, 54, 75, 8.73, 0.04, 6.0, 32.4],
  [210, 0.81, 56, 68, 8.58, 0.01, 6.0, 32.4],
  [215, 0.82, 56, 76, 8.44, 0.0, 6.0, 32.5],
  [220, 0.8, 57, 68, 8.32, 0.0, 6.0, 32.5],
  [225, 0.82, 57, 75, 8.21, 0.0, 6.0, 32.6],
  [230, 0.84, 58, 67, 8.13, 0.0, 6.0, 32.6],
  [235, 0.84, 58, 73, 8.07, 0.0, 6.0, 32.6],
  [240, 0.83, 57, 63, 8.05, 0.1, 6.0, 32.6],
];
// movement in the recordings (artifact_flag or accel_g > 0.15), [from, to] s
const SIM_MOVES = [
  [52.3, 56.7],
  [96.3, 97.8],
  [196.4, 198.2],
];
let simMin = store.get("simMin", 4); // chosen length of the simulation, in minutes
// "In crisis" off (settings): the launch checks (refuge home, bench) find a calm person (the scenario's last, stable-calm values),
// so the calm path can be tested; the sessions still follow the panic scenario from its start
let simCalmStart = store.get("simCalmStart", false),
  checking = false; // the current read is a launch check (start(now, true))
const sim = { t: 0, phase: 0, breath: 0, d: {} };
// SimData-like frame at the current point of the simulation (time stretched to the chosen length)
function simFrame(dt) {
  const real = Math.max(0, (performance.now() - sessionStart) / 1000);
  const t =
    checking && simCalmStart
      ? SIM_LEN
      : Math.min(SIM_LEN, (real * SIM_LEN) / (simMin * 60));
  let i = 0;
  while (i < SIM_KEYS.length - 2 && SIM_KEYS[i + 1][0] <= t) i++;
  const a = SIM_KEYS[i],
    b = SIM_KEYS[i + 1],
    k = Math.min(1, (t - a[0]) / (b[0] - a[0])),
    v = (j) => a[j] + (b[j] - a[j]) * k;
  let end = 0;
  sim.phase = SIM_PHASES.findIndex((p) => t < (end += p.s));
  if (sim.phase < 0) sim.phase = SIM_PHASES.length - 1;
  sim.t = real;
  // the simulated person breathes at the scenario's rate (in real time: the breaths are not stretched)
  const rate = v(6);
  simUser.cycle = 60 / rate;
  simUser.ratio = 0.45 + 0.15 * lin(rate, 20, 6); // short exhale in crisis → 60 % when calm
  sim.breath = (sim.breath + (dt * rate) / 60) % 1;
  const moving = SIM_MOVES.some(([f, e]) => t >= f && t < e);
  sim.d = {
    coh: v(1),
    rmssd: v(2),
    bpm: v(3),
    edaTonic: v(4),
    edaPhasic: v(5),
    skinTemp: v(7),
    accel: moving ? 0.5 : 0.03,
    artifact: moving,
    state: SIM_PHASES[sim.phase].name,
    resp: sim.breath < 1 - simUser.ratio ? "inhale" : "exhale",
    rate,
  };
  return sim.d;
}
const simInfo = () => {
  const total = simMin * 60,
    p = SIM_PHASES[sim.phase],
    from = SIM_PHASES.slice(0, sim.phase).reduce((a, q) => a + q.s, 0);
  const mmss = (x) =>
    `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, "0")}`;
  return `phase ${sim.phase + 1}/5 ${p.name} (${mmss((from / SIM_LEN) * total)}–${mmss(((from + p.s) / SIM_LEN) * total)})  ${mmss(Math.min(sim.t, total))} / ${mmss(total)}`;
};
// the embedded crisis scenario is no longer used (Gwen 18.12: SimData or the manual slider); its code stays dormant
const usingSim = () => false;

/* The breathing window (Create your refuge): three channels, each 0 → 1 and only ever rising
 * (positive feedback only), validated with Gwen on 17.12:
 * - size: the measured breathing rate, 20/min → 0, 6/min → 1 (big circle = slowest breathing)
 * - color: HRV coherence (10 s mean) + RMSSD → saturation of the refuge (slow layer)
 * - sharp: drop of the tonic EDA from the session's peak (−30 % → 1); a phasic EDA peak (a sweat burst
 *   of a few seconds: a noise, a thought, a surprise) only pauses it: it moves again after ~10 s without a peak */
const PHASIC_PEAK = 0.8, // phasic EDA above this = a peak (0.5 paused too often, Gwen 17.12)
  PHASIC_QUIET = 10, // s without a peak before the sharpness may rise again
  TONIC_FULL = 0.3; // tonic drop from the peak that gives full sharpness
const win = { size: 0, color: 0, sharp: 0, quiet: 0 };
/* A session starts from the home's look (Gwen 17.12: "a mean on the home, it may go down a little once the data
 * is collected"): win0 = that start; it holds through the first breaths, then the window may settle once to the
 * measured values, at most SETTLE_DROP lower, and from there it only rises. */
const SETTLE_DROP = 0.15;
let win0 = null;
function updateWindow(dt, d, rate) {
  const k = Math.min(1, dt / 12); // smoothing over ~12 s so that nothing jumps (Gwen 17.12)
  const size = lin(rate, 20, 6);
  // the home (a launch reading): the circle's size follows the breathing rate both ways (a mean, not a session)
  if (checking) {
    if (size !== null) win.size += (size - win.size) * k;
    return;
  }
  if (trend.breaths <= DARK_BREATHS) return; // the first breaths give the baseline
  const coh = stabWin.length ? stabWin.reduce((a, s) => a + s.c, 0) / stabWin.length : d.coh;
  const color = 0.6 * (lin(coh, 0.3, 0.7) ?? 0) + 0.4 * (lin(d.rmssd, 15, 55) ?? 0);
  if (win0) {
    // once, after the baseline: down to what was measured, never more than SETTLE_DROP under the home's look
    // (never up here: a higher reading is reached through the smoothing below, no jump, Gwen 18.12)
    if (size !== null) win.size = Math.min(win0.size, Math.max(size, win0.size - SETTLE_DROP));
    win.color = Math.min(win0.color, Math.max(color, win0.color - SETTLE_DROP));
    win0 = null;
  }
  const up = (key, v) => {
    if (v !== null && v !== undefined && !isNaN(v)) win[key] = Math.max(win[key], win[key] + (v - win[key]) * k);
  };
  up("size", size);
  up("color", color);
  win.quiet = d.edaPhasic > PHASIC_PEAK ? 0 : win.quiet + dt;
  if (win.quiet >= PHASIC_QUIET && trend.edaPeak && d.edaTonic !== undefined)
    up("sharp", lin(trend.edaPeak - d.edaTonic, 0, TONIC_FULL * trend.edaPeak));
}

// latest values, shown in the settings panel
const dbg = { avg: null, coh: null, gain: 0, moving: false };
function updateTarget(dt) {
  if (src === "manual") {
    target = manual;
    return;
  }
  // SimData, or the simulation when it is not running: the same rules for both
  const live = !usingSim(),
    d = live ? last : simFrame(dt),
    rate = live ? (meas.cycle ? 60 / meas.cycle : null) : d.rate;
  // count the person's breaths since the start (one per new inhale)
  if (d.resp === "inhale" && trend.lastPhase !== "inhale") trend.breaths++;
  trend.lastPhase = d.resp;
  // "validated" data: no movement artefact, and the state must hold ~10 s
  // (HRV needs several breaths to mean something)
  dbg.moving = !!(d.artifact || d.accel > MOVE_G);
  if (dbg.moving) {
    validFor = 0;
    stabWin.length = 0;
    return;
  }
  validFor += dt;
  const now = performance.now();
  stabWin.push({
    t: now,
    v: watchScore(dt, d, rate),
    a: trend.abs,
    c: d.coh ?? 0,
  });
  updateWindow(dt, d, rate);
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
  Object.assign(dbg, { avg, coh, gain });
  // as soon as the state improves, a faint glow (at most GLOW) appears;
  // the refuge only fully opens with a high HRV coherence (slow, regular breathing)
  const glow = GLOW * Math.pow(gain, 0.35),
    full = gain * smooth(COH_MIN, COH_FULL, coh);
  // the first breaths stay in the dark: they give the baseline
  // (is the state getting worse or better?) before anything lights up
  target = trend.breaths <= DARK_BREATHS ? 0 : Math.max(glow, full);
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
// launch checks: a state under this is a crisis, strong stress included (panic peak of the embedded scenario
// ≈ 0.23; SimData's "Cognitive Stress / Overload" measured ≈ 0.35–0.42; "Baseline / Neutral" estimated ≈ 0.7)
const CRISIS = 0.5;
const W = {
  coh: 0.35,
  rmssd: 0.2,
  bpm: 0.15,
  resp: 0.1,
  edaTonic: 0.1,
  edaPhasic: 0.1,
};
const stabWin = [];
const trend = {
  edaPeak: 0,
  parts: null,
  abs: null,
  worst: 1,
  breaths: 0,
  lastPhase: null,
};
const lin = (v, a, b) =>
  v === undefined || v === null || isNaN(v)
    ? null
    : Math.max(0, Math.min(1, (v - a) / (b - a)));
function watchScore(dt, d, rate) {
  if (d.edaTonic !== undefined)
    trend.edaPeak = Math.max(trend.edaPeak, d.edaTonic);
  const parts = {
    coh: lin(d.coh, 0.1, 0.8),
    rmssd: lin(d.rmssd, 15, 55), // ms
    bpm: lin(d.bpm, 115, 75), // lower = calmer
    resp: lin(rate, 20, 7), // breaths/min, slower = calmer
    edaTonic: trend.edaPeak
      ? lin(trend.edaPeak - d.edaTonic, 0, 0.3 * trend.edaPeak)
      : null,
    edaPhasic: lin(d.edaPhasic, 1, 0), // fewer sweat bursts = calmer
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
    wsum = 0,
    asum = 0,
    awsum = 0;
  for (const key in W)
    if (trend.parts[key] !== null && trend.parts[key] !== undefined) {
      sum += W[key] * trend.parts[key];
      wsum += W[key];
      // absolute state (launch checks): the drop from the session's EDA peak means nothing yet
      if (key !== "edaTonic") {
        asum += W[key] * trend.parts[key];
        awsum += W[key];
      }
    }
  trend.abs = awsum ? asum / awsum : null;
  return wsum ? sum / wsum : 0;
}
/* State right now (0 = crisis, 1 = calm), for the launch checks (refuge home, bench): the watch score averaged
 * over the artefact-free data read so far, without the progress rules (10 s wait, first breaths in the dark,
 * gain since the worst moment) that keep `calm` at 0 at the start of every session. null = no data yet.
 * The simulation is SimData's panic scenario: it counts as a crisis (unless "In crisis" is off). */
function state() {
  if (src === "manual") return manual;
  if (usingSim() && !(checking && simCalmStart)) return 0;
  const vals = stabWin.map((s) => s.a).filter((a) => a !== null);
  return vals.length ? vals.reduce((x, y) => x + y, 0) / vals.length : null;
}
export const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/* ---------- Session ---------- */
// The exercise's visuals (refuge, music, guide, particles, look) never jump straight to the stable look, whatever the
// data says (the manual slider starts at calm): nothing changes during the first breaths, then at most a steady
// rise, full about a minute in, so that the exercise means something (Gwen 18.12). The data itself is untouched.
const SHOW_DARK = 12, // s (≈ the guide's first 2 breaths)
  SHOW_FULL = 60; // s
const showRamp = () =>
  Math.max(0, Math.min(1, ((performance.now() - sessionStart) / 1000 - SHOW_DARK) / (SHOW_FULL - SHOW_DARK)));
function step(dt) {
  updateTarget(dt);
  if (src === "manual") Object.assign(win, { size: manual, color: manual, sharp: manual });
  // rises slowly, falls a little faster (no false "all is well")
  const rate = target > calm ? 0.02 : 0.05;
  calm +=
    Math.max(-rate * dt * 10, Math.min(rate * dt * 10, target - calm)) * 0.5;
  if (src === "manual") calm = target;
  stab = Math.max(stab, calm);
}
// check: a launch check (crisis or not) rather than a breathing session
// init: the look the session starts from (Create your refuge: the home's { size, color, sharp })
function start(now, check = false, init = null) {
  checking = check;
  stab = calm = target = validFor = 0;
  stabWin.length = 0;
  Object.assign(win, { size: 0, color: 0, sharp: 0, quiet: 0 }, init || {});
  win0 = init ? { size: win.size, color: win.color } : null;
  Object.assign(trend, {
    edaPeak: 0,
    parts: null,
    abs: null,
    worst: 1,
    breaths: 0,
    lastPhase: null,
  });
  sessionStart = now;
  active = true;
  if (src === "simdata" && (!ws || last.closed)) connectSimData();
}
function setSource(value) {
  src = value;
  if (src === "simdata") connectSimData();
  else if (ws) {
    ws.close();
    ws = null;
  }
}
/* SimData availability: probed at launch, on every return to the refuge choice and each time the settings
 * open. Not found: the source falls back to the simulation. */
let probing = null;
function probe() {
  if (probing) return probing;
  if (!simdataLive() && (!ws || last.closed)) connectSimData();
  probing = new Promise((resolve) =>
    setTimeout(
      () => {
        probing = null;
        const ok = simdataLive();
        if (!ok && src === "simdata") setSource("manual");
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
// live values and their goal, for the settings panel
function readout() {
  if (src === "manual") return "Source: manual slider";
  const sim = usingSim(),
    d = sim ? simFrame(0) : last,
    ub = userBreath(),
    f2 = (x) =>
      x === null || x === undefined || isNaN(x) ? "–" : (+x).toFixed(2),
    pct = (x) => Math.round(x * 100) + " %",
    drop =
      trend.edaPeak && d.edaTonic !== undefined
        ? (trend.edaPeak - d.edaTonic) / trend.edaPeak
        : 0;
  const sec = (t) => `\n\n${t.toUpperCase()}`;
  const paused = win.quiet < PHASIC_QUIET ? `paused by an EDA peak (${Math.floor(win.quiet)}/${PHASIC_QUIET} s)` : "";
  return (
    "SOURCE  " +
    (sim
      ? checking && simCalmStart
        ? "embedded scenario, launch check (calm)"
        : `simulation, ${simInfo()}`
      : `SimData (${d.state || "live"})`) +
    (src === "simdata" && !simdataLive() ? `\n        SimData ${last.closed ? "disconnected" : "not found"}: simulation used` : "") +
    sec("Body") +
    row("Breathing", `${(60 / ub.cycle).toFixed(1)} /min`, "6 /min") +
    row("Coherence", `${f2(d.coh)} (10 s ${f2(dbg.coh)})`, "glow 0.4, full 0.7") +
    row("Heart", `${Math.round(d.bpm) || "–"} bpm`, "75") +
    row("RMSSD", `${Math.round(d.rmssd) || "–"} ms`, "55") +
    row("EDA tonic", `−${pct(Math.max(0, drop))} from peak`, "−30 %") +
    row("EDA phasic", f2(d.edaPhasic), `peak above ${PHASIC_PEAK}`) +
    sec("Window (each only grows)") +
    row("Circle", pct(win.size), "breathing 20 → 6 /min") +
    row("Colour", pct(win.color), "coherence + RMSSD") +
    row("Sharpness", pct(win.sharp), paused || "EDA tonic drop") +
    sec("State") +
    row("Check", dbg.moving ? "MOVEMENT, ignored" : validFor > STAB_WINDOW ? "stable" : `${Math.floor(validFor)}/${STAB_WINDOW} s`, `breaths ${trend.breaths}${trend.breaths <= DARK_BREATHS ? `, first ${DARK_BREATHS} dark` : ""}`) +
    row("Calm score", f2(dbg.avg), "1") +
    row("Gain", pct(dbg.gain), "since worst moment") +
    row("State now", f2(state()), `crisis under ${CRISIS}`) +
    row("Calm now", f2(calm), `aims at ${f2(target)}`) +
    row("Progress", f2(stab), "only rises")
  );
}
// one aligned line of the readout: label, value, goal / note
const row = (label, value, note = "") => `\n${label.padEnd(12)}${String(value).padEnd(20)}${note}`;

export const Bio = {
  get calm() {
    return calm;
  },
  get stab() {
    return stab;
  },
  // the most a session's visuals may show so far (0 → 1, see showRamp): use Math.min(Bio.calm, Bio.ramp)…
  get ramp() {
    return showRamp();
  },
  // the breathing window's channels (each 0 → 1, only rising)
  get win() {
    return win;
  },
  get src() {
    return src;
  },
  setSource,
  get simMin() {
    return simMin;
  },
  set simMin(v) {
    simMin = v;
    store.set("simMin", v);
  },
  get wsUrl() {
    return wsUrl;
  },
  set wsUrl(v) {
    wsUrl = v;
    store.set("ws", v);
    if (ws) {
      ws.close();
      ws = null;
    }
  },
  get simCalmStart() {
    return simCalmStart;
  },
  set simCalmStart(v) {
    simCalmStart = v;
    store.set("simCalmStart", v);
  },
  set manual(v) {
    manual = v;
  },
  get state() {
    return state();
  },
  // launch check: a crisis if the state is under CRISIS (no data = no crisis)
  get crisis() {
    const s = state();
    return s !== null && s < CRISIS;
  },
  start, // session start (now = performance.now(); true after it: a launch check)
  stop: () => (active = false),
  step, // every frame of a session (dt in s)
  live: simdataLive,
  probe,
  readout,
  row,
  // heart rate now (bpm): SimData, or the simulation when it is not running
  get bpm() {
    return (usingSim() ? simFrame(0).bpm : last.bpm) || null;
  },
  userBreath, // the person's breathing: measured, or the simulation's
  breathNow, // where they are in it now (calibration's circle)
  simFrame, // moves the simulation to now (its simulated breathing included)
  // resting values right now (SimData only), for the calibration
  sample: () =>
    simdataLive()
      ? { bpm: last.bpm, coh: last.coh, rmssd: last.rmssd, cycle: meas.cycle }
      : null,
};
