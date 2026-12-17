/* Settings panel (⚙ or the D key), the same on every page: biodata source and simulation (its length and calm
 * "In crisis": shown only when it is chosen), calibration length (only where there is a calibration),
 * sound, and the guide's companions (brightness, vibration, flashlight, Glyph). Choices are saved (store.js). */
import { Bio } from "./biodata.js";
import { Companion, glyphSupported, torchSupported } from "./companion.js";
import { store } from "./store.js";
import { T } from "./tracks.js";
import "./settings.css";

const HTML = `
  <!-- the prototype (the Android app has no address bar to change it, Gwen 17.12) -->
  <div class="row">Version <select id="version">
    <option value="v1">YouTube video (v1)</option>
    <option value="v2">Create your refuge (v2)</option>
    <option value="v4">In game parallax (v4)</option>
  </select></div>
  <!-- Create your refuge, on its home once the tutorial is done: its explanation and reminders again (create.js) -->
  <div class="row" id="refuge-links" hidden>
    <button id="open-help" class="chip">How it works</button><button id="open-reminders" class="chip">Reminders</button>
  </div>
  <!-- first: the same whatever the biodata source -->
  <div class="row" id="cal-row">Calibration <input id="cal-len" type="range" min="5" max="60" step="5" /><span id="cal-len-v"></span></div>
  <div class="row"><b>Biodata source</b></div>
  <label><input id="src-simdata" type="radio" name="src" value="simdata" /> SimData <span id="sim-state"></span></label>
  <label><input type="radio" name="src" value="auto" /> Embedded scenario (SimData panic scenario)</label>
  <label><input type="radio" name="src" value="manual" /> Manual slider</label>
  <input id="ws-url" aria-label="SimData address" />
  <div id="sim-opts" class="group">
    <label><input type="checkbox" id="sim-crisis" /> In crisis (off: calm at launch, the refuge home opens)</label>
    <div class="row">Scenario length <input id="sim-len" type="range" min="1" max="8" step="0.5" /><span id="sim-len-v"></span></div>
  </div>
  <div class="row" id="calm-row">Calm <input id="stab-slider" type="range" min="0" max="1" step="0.01" value="0" /></div>
  <div class="row" id="sound-head"><b>Sound</b></div>
  <label><input type="checkbox" id="opt-mute" /> Sound</label>
  <div class="row">Guide sound <input id="guide-vol" type="range" min="0" max="1" step="0.05" /><span id="guide-vol-v"></span></div>
  <div class="row">Music <input id="music-vol" type="range" min="0" max="1" step="0.05" /><span id="music-vol-v"></span></div>
  <div class="row"><b>Particles</b></div>
  <label><input type="checkbox" id="opt-particles" /> Particles over the refuge</label>
  <div class="row">Style <select id="particle-style">
    <option value="auto">Auto (the game's, fireflies otherwise)</option>
    <option value="fireflies">Fireflies</option><option value="orbs">Glowing orbs</option>
    <option value="rain">Rain</option><option value="leaves">Leaves</option><option value="sparks">Fire sparks</option>
    <option value="snow">Snow</option><option value="bubbles">Plankton bubbles</option>
  </select></div>
  <div class="row"><b>With the guide</b></div>
  <label><input type="checkbox" id="opt-bright" /> Brightness follows the breathing</label>
  <label><input type="checkbox" id="opt-vibe" /> Vibration at each breath</label>
  <label id="opt-torch-row" hidden><input type="checkbox" id="opt-torch" /> Flashlight glows with the breathing</label>
  <div id="opt-glyph" class="group">
    <div class="row">Glyph lights (Nothing phone)</div>
    <label><input type="radio" name="glyph" value="none" /> No Glyph</label>
    <label><input type="radio" name="glyph" value="strip" /> The C strip fills with the breathing</label>
    <label><input type="radio" name="glyph" value="glow" /> Every light glows with the breathing</label>
    <label><input type="radio" name="glyph" value="around" /> The strips fill one after the other, around the camera</label>
  </div>
  <pre id="readout"></pre>`;

const GLYPH_MODES = ["none", "strip", "glow", "around"];
const pct = (v) => Math.round(v * 100) + " %";
const soundListeners = [];
export const particleListeners = []; // fn(Settings) when the particle settings change (main.js)

export const Settings = {
  muted: store.get("muted", false),
  guideVolume: store.get("guideVolume", 0.6), // guide sound (0 → 1)
  musicVolume: store.get("musicVolume", 1), // the refuge's music / video sound at its fullest (0 → 1)
  calibS: store.get("calibS", 60), // calibration of "Create your refuge" (s)
  particles: store.get("particles", true), // particles over the refuge (src/particles.js)
  particleStyle: store.get("particleStyle", "auto"),
  el: null,
  shown: () => !!Settings.el?.classList.contains("show"),
  // fn(Settings) now and whenever the sound settings change
  onSound(fn) {
    soundListeners.push(fn);
    fn(Settings);
  },
  setMuted(v) {
    Settings.muted = v;
    store.set("muted", v);
    Settings.el.querySelector("#opt-mute").checked = !v;
    soundListeners.forEach((fn) => fn(Settings));
  },
  readout(text) {
    if (Settings.shown())
      Settings.el.querySelector("#readout").textContent = text;
  },
  probe: () => Promise.resolve(false), // set by mountSettings
};

/* parent: where the panel goes; gear: its button; veil: the brightness companion's veil (browser);
 * canOpen: whether the panel may open on the current screen; calibration: whether the calibration length is
 * shown (only in the track that has a calibration) */
export function mountSettings({ parent, gear, veil, canOpen = () => true, calibration = () => false }) {
  const el = document.createElement("div");
  el.id = "debug";
  el.innerHTML = HTML;
  parent.appendChild(el);
  Settings.el = el;
  const $ = (id) => el.querySelector("#" + id);
  const toggle = () => {
    if (!canOpen() || !el.classList.toggle("show")) return;
    $("cal-row").hidden = !calibration();
    $("refuge-links").hidden = !T.refugeLinks?.();
    Settings.probe(); // opening re-checks SimData
  };
  gear.addEventListener("click", toggle);
  document.addEventListener("keydown", (e) => {
    if (e.key === "d" && e.target.tagName !== "INPUT") toggle();
  });
  el.addEventListener("pointerdown", (e) => e.stopPropagation()); // the page underneath keeps its own gestures

  // version: the prototype shown (index.html#v1 / #v2 / #v4; the game page belongs to v4)
  const top = location.hash.slice(1).split("/")[0];
  $("version").value = /game\.html$/.test(location.pathname)
    ? "v4"
    : { create: "v2", parallax: "v4", game: "v4" }[top] || top || "v2";
  $("version").addEventListener("change", (e) => {
    if (/game\.html$/.test(location.pathname)) location.href = "./index.html#" + e.target.value;
    else {
      location.hash = e.target.value;
      location.reload(); // the router reads the address on load
    }
  });

  // biodata source
  const showSource = () => {
    el.querySelector(`input[name=src][value=${Bio.src}]`).checked = true;
    $("calm-row").style.display = Bio.src === "manual" ? "" : "none"; // the Calm slider only drives manual mode
    $("sim-opts").hidden = Bio.src !== "auto"; // length and demo: only with the simulation
  };
  el.querySelectorAll("input[name=src]").forEach((r) =>
    r.addEventListener("change", () => {
      Bio.setSource(r.value);
      showSource();
    }),
  );
  showSource();
  // SimData not found: its option is disabled and the source falls back to the simulation
  Settings.probe = () => {
    const state = $("sim-state");
    state.className = "";
    state.textContent = "looking…";
    return Bio.probe().then((ok) => {
      state.className = ok ? "on" : "ko";
      state.textContent = ok ? "connected" : "not found";
      $("src-simdata").disabled = !ok;
      showSource();
      return ok;
    });
  };
  $("ws-url").value = Bio.wsUrl;
  $("ws-url").addEventListener("change", () => {
    Bio.wsUrl = $("ws-url").value;
    Settings.probe(); // new address: check it (and switch to it if the source is still SimData)
  });
  // "In crisis" (on by default): off, the launch checks find a calm person
  $("sim-crisis").checked = !Bio.simCalmStart;
  $("sim-crisis").addEventListener("change", () => (Bio.simCalmStart = !$("sim-crisis").checked));
  $("stab-slider").addEventListener(
    "input",
    () => (Bio.manual = +$("stab-slider").value),
  );

  // sliders: [id, read, write, label]
  for (const [id, get, set, fmt] of [
    ["sim-len", () => Bio.simMin, (v) => (Bio.simMin = v), (v) => v + " min"], // the 5 phases keep their share
    [
      "cal-len",
      () => Settings.calibS,
      (v) => store.set("calibS", (Settings.calibS = v)),
      (v) => v + " s",
    ],
    [
      "guide-vol",
      () => Settings.guideVolume,
      (v) => store.set("guideVolume", (Settings.guideVolume = v)),
      pct,
    ],
    [
      "music-vol",
      () => Settings.musicVolume,
      (v) => store.set("musicVolume", (Settings.musicVolume = v)),
      pct,
    ],
  ]) {
    const input = $(id),
      label = () => ($(id + "-v").textContent = fmt(get()));
    input.value = get();
    label();
    input.addEventListener("input", () => {
      set(+input.value);
      label();
      if (id.endsWith("-vol")) soundListeners.forEach((fn) => fn(Settings));
    });
  }
  $("opt-particles").checked = Settings.particles;
  $("opt-particles").addEventListener("change", () => {
    Settings.particles = $("opt-particles").checked;
    store.set("particles", Settings.particles);
    particleListeners.forEach((fn) => fn(Settings));
  });
  $("particle-style").value = Settings.particleStyle;
  $("particle-style").addEventListener("change", () => {
    Settings.particleStyle = $("particle-style").value;
    store.set("particleStyle", Settings.particleStyle);
    particleListeners.forEach((fn) => fn(Settings));
  });
  $("opt-mute").checked = !Settings.muted;
  $("opt-mute").addEventListener("change", () =>
    Settings.setMuted(!$("opt-mute").checked),
  );

  // companions of the guide (off by default except brightness, remembered)
  for (const [id, key] of [
    ["opt-bright", "brightness"],
    ["opt-vibe", "vibration"],
    ["opt-torch", "torch"],
  ]) {
    Companion[key] = store.get(key, key === "brightness"); // brightness on by default
    $(id).checked = Companion[key];
    $(id).addEventListener("change", () => {
      Companion[key] = $(id).checked;
      store.set(key, Companion[key]);
      if (key !== "vibration" && !Companion[key]) Companion.stop(veil);
    });
  }
  torchSupported().then((ok) => ($("opt-torch-row").hidden = !ok));
  // Glyph (Android app only): one effect at a time, or none; earlier versions saved two on / off options
  $("opt-glyph").hidden = !glyphSupported;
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
  el.querySelector(`input[name=glyph][value=${glyphMode}]`).checked = true;
  el.querySelectorAll("input[name=glyph]").forEach((r) =>
    r.addEventListener("change", () => {
      Companion.glyph = r.value;
      store.set("glyphMode", r.value);
      if (r.value === "none") Companion.stop(veil);
    }),
  );
}
