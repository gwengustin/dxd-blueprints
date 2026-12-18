/* The design system page (design-system.html): the foundations, then each component once in its states.
 * Nothing here is a copy of a value where the app has a class or an id: the samples use them, the colours and the
 * text levels' numbers are read from the app's styles (getComputedStyle), the words come from the app's data. */
import "../shared/style.css";
import "../v2/create.css";
import "./design.css";
import { PARTICLE_STYLES, createParticles } from "../shared/particles.js";
import { SYMPTOMS } from "../shared/symptoms.js";
import { WORLDS, gamePhoto } from "../shared/worlds.js";
import { SOURCE_ICONS } from "../v2/icons.js";

const $ = (id) => document.getElementById(id);
const PHOTO = "./shared/games/hkc.jpg"; // the refuge behind the samples (City of Tears)

// "rgb(238, 238, 238)" → "#eeeeee", "rgba(255, 255, 255, 0.85)" → "#ffffff 85 %"
function hex(c) {
  const [r, g, b, a] = c.match(/[\d.]+/g).map(Number);
  const h =
    "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");
  return a == null || a === 1 ? h : `${h} ${Math.round(a * 100)} %`;
}

/* ---------- Colours: the app's tokens (:root in src/shared/style.css) ---------- */
const COLOURS = [
  ["--c-black", "black", "Every screen's background"],
  [
    "--c-white",
    "white",
    "Titles, texts, selected, the circle and buttons' lines",
  ],
  ["--c-grey", "grey", "Secondary: a row's value, chips not chosen, icons"],
  ["--c-dim", "dim", "Notes, links, hints, warnings, chevrons"],
  ["--c-line", "line", "Outlines of chips, rows, fields; unchosen circles"],
  ["--c-glow", "glow", "Warm glow around what is chosen"],
];
function renderColours() {
  const box = $("ds-colours"),
    root = getComputedStyle(document.documentElement);
  for (const [token, name, use] of COLOURS) {
    const v = root.getPropertyValue(token).trim(),
      triplet = /^\d/.test(v), // the glow: an r, g, b triplet
      c = triplet ? `rgb(${v})` : v;
    const row = document.createElement("div");
    row.className = "ds-colour";
    row.innerHTML = `<span class="ds-swatch" style="background:${c}"></span><b>${name} · ${triplet ? hex(c) : v}</b><span>${use} · <code>${token}</code></span>`;
    box.appendChild(row);
  }
}

/* ---------- Text levels ---------- */
// [name, where it is used, the sample's markup (the app's class or element; ds-t-* for the ones the app styles by id)]
const LEVELS = [
  [
    "title · 23 light",
    "One per screen: its question or instruction; also a refuge's name, an exercise's title",
    `<h1>What is your refuge?</h1>`,
  ],
  [
    "text · 16",
    "Everything else you read or tap: texts, buttons, rows",
    `<span class="ds-t-button">I feel good</span>`,
  ],
  [
    "small · 13",
    "Secondary lines (grey or dim): a note, a row's value, a chip, a hint, a warning",
    `<p class="sub">It starts softly and rises as you calm down</p>`,
  ],
  [
    "breathing · light, +2px",
    "The words of the breathing only: 16 in the circle (Start breathing), 13 along the arcs (Breathe in / out)",
    `<span class="ds-t-cue">Breathe in</span>`,
  ],
];
function renderType() {
  const box = $("ds-type");
  LEVELS.forEach(([name, where, html], i) => {
    const row = document.createElement("div");
    row.className = "ds-level";
    row.innerHTML = `<span class="ds-n">${i + 1}</span><div class="ds-sample">${html}</div><div class="ds-spec"><b>${name}</b><span class="ds-px"></span><span>${where}</span></div>`;
    box.appendChild(row);
  });
  // the numbers once the font is in (the sample's own text element: the innermost one)
  const spec = () =>
    box.querySelectorAll(".ds-level").forEach((row) => {
      let el = row.querySelector(".ds-sample > *");
      while (el.firstElementChild) el = el.firstElementChild;
      const cs = getComputedStyle(el),
        ls = cs.letterSpacing === "normal" ? "" : ` · +${cs.letterSpacing}`;
      row.querySelector(".ds-px").textContent =
        `${cs.fontSize} / ${cs.fontWeight}${ls} · ${hex(cs.color)}`;
    });
  spec();
  document.fonts?.ready.then(spec);
}

/* ---------- Icons: the music sources' marks after the app's line icons ---------- */
function renderIcons() {
  const names = {
    file: "a file",
    builtin: "ambient sounds",
    none: "no music",
    spotify: "Spotify",
    apple: "Apple Music",
    ytmusic: "YouTube Music",
  };
  for (const [id, svg] of Object.entries(SOURCE_ICONS))
    $("ds-icons").insertAdjacentHTML(
      "beforeend",
      `<div class="ds-ic"><span class="ds-ic-box">${svg}</span><span>${names[id]}</span></div>`,
    );
}

/* ---------- Components with a state to show ---------- */
function components() {
  // play button: play ⇄ pause
  $("pic-play").addEventListener("click", () => {
    const on = $("screen-picture").classList.toggle("playing");
    $("ds-play-cap").textContent = on ? "pause (playing)" : "play";
    $("pic-play").setAttribute(
      "aria-label",
      on ? "Pause the preview" : "Play the preview",
    );
  });
  // row with a badge and a note (as the music screen's sourceRow)
  $("ds-row-full").innerHTML =
    `<button class="row-btn"><span class="badge">${SOURCE_ICONS.spotify}</span><span class="k">Spotify<small>Connect your account</small></span><span class="chev">›</span></button>`;
  // check rows (as renderSymptoms): tap to change their state
  const check = (box, on) => {
    const sy = SYMPTOMS[on ? 0 : 1],
      b = document.createElement("button");
    b.className = "row-btn symptom check" + (on ? "" : " off");
    b.innerHTML = `<span class="badge"></span><span class="k">${sy.name}</span>`;
    b.addEventListener("click", () => b.classList.toggle("off"));
    $(box).appendChild(b);
  };
  check("ds-check-off", false);
  check("ds-check-on", true);
  // badges
  $("ds-badge-s").innerHTML = SOURCE_ICONS.file;
  $("ds-badge-l").innerHTML = SOURCE_ICONS.spotify;
  // slider
  const vol = $("ds-vol"),
    show = () =>
      ($("ds-vol-cap").textContent = Math.round(vol.value * 100) + " %");
  vol.addEventListener("input", show);
  show();
  // refuge circles (as openSource): new, a refuge, the current one
  const w = WORLDS.filter((x) => !x.custom && x.id !== "hk");
  const rp = (cls, img, name, cap) =>
    `<figure class="ds-state ds-rp"><button class="rp ${cls}"><span class="ph">${img ? `<img alt="" src="${img}">` : ""}</span><span class="name">${name}</span></button><figcaption>${cap}</figcaption></figure>`;
  const other = w.find((x) => x.id === "fw") || w[0],
    current = w.find((x) => x.id === "hkc") || w[1];
  $("ds-refuge").innerHTML =
    rp("own new", null, "Create a refuge", "new") +
    rp("game", gamePhoto(other), other.name.replace(": ", "<br>"), "default") +
    rp(
      "game selected",
      gamePhoto(current),
      current.name.replace(": ", "<br>"),
      "current",
    );
  // pictures behind the refuge looks
  document
    .querySelectorAll(".ds-pic")
    .forEach((e) => (e.style.backgroundImage = `url(${PHOTO})`));
  document
    .querySelectorAll(".ds-on-refuge, .ds-popup")
    .forEach((e) => (e.style.backgroundImage = `url(${PHOTO})`));
}

/* ---------- The breathing circle's arcs, with their gaps (as drawArcs in src/shared/app.js) ---------- */
const IN = 0.4, // the inhale's share of the circle (4 s in / 6 s out, src/shared/app.js)
  GAP = 0.2, // half of each gap (rad)
  CUE_R = 124, // "Breathe in / out" along the arcs, just outside them
  M = 2 * Math.PI * IN;
const arcPt = (phi, r) => [150 - r * Math.sin(phi), 150 + r * Math.cos(phi)];
function arcPath(a, b, r = 115) {
  const [x1, y1] = arcPt(a, r),
    [x2, y2] = arcPt(b, r);
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${b - a > Math.PI ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}
const ARCS = { in: [GAP, M - GAP], out: [M + GAP, 2 * Math.PI - GAP] };
function drawArcs() {
  document
    .querySelectorAll("[data-arc]")
    .forEach((p) => p.setAttribute("d", arcPath(...ARCS[p.dataset.arc])));
  document
    .querySelectorAll("[data-cue]")
    .forEach((p) =>
      p.setAttribute("d", arcPath(...ARCS[p.dataset.cue], CUE_R)),
    );
}
// one breath: the ball eased along the inhale arc (4 s), then the exhale arc (6 s)
const ease = (x) => 0.5 - 0.5 * Math.cos(Math.PI * x);
function breathAt(t) {
  const inhale = t < 4,
    [a, b] = ARCS[inhale ? "in" : "out"],
    k = ease(inhale ? t / 4 : (t - 4) / 6);
  return {
    phase: inhale ? "in" : "out",
    phi: a + (b - a) * k,
    fill: inhale ? k : 1 - k,
  };
}

/* ---------- Particles: one tile, its style chosen with the chips ---------- */
function particles() {
  const tile = $("ds-tile"),
    cv = tile.querySelector("canvas"),
    svg = tile.querySelector("svg"),
    fx = createParticles();
  fx.rich = true; // v2's look, as in the app
  // the drawn circle (r 115 of the svg's 300), as circleOrigin in src/v2/create.js
  const origin = () => {
    const c = cv.getBoundingClientRect(),
      r = svg.getBoundingClientRect();
    return {
      x: r.left + r.width / 2 - c.left,
      y: r.top + r.height / 2 - c.top,
      r: (r.width * 115) / 300,
      gaps: [0, M],
      half: GAP,
    };
  };
  const L = { fx, cv, style: "fireflies", origin, w: 0 };
  const box = $("ds-chips-parts");
  const draw = () => {
    box.innerHTML = "";
    for (const s of PARTICLE_STYLES) {
      const b = document.createElement("button");
      b.className = "chip" + (s === L.style ? " on" : "");
      b.setAttribute("aria-pressed", s === L.style);
      b.textContent = s;
      b.addEventListener("click", () => {
        L.style = s;
        L.w = 0; // starts again with that style
        draw();
      });
      box.appendChild(b);
    }
  };
  draw();
  return L;
}

/* ---------- One animation loop for everything that breathes ---------- */
function animate(L) {
  const calm = $("ds-calm"),
    breath = $("ds-breath"),
    ball = breath.querySelector(".ds-ball"),
    bar = document.querySelector("#cal-bar i"),
    scale = $("explain-scale"),
    reduce = matchMedia("(prefers-reduced-motion: reduce)"),
    t0 = performance.now();
  let raf = 0,
    last = t0;
  function frame(now, dt) {
    const s = (now - t0) / 1000,
      b = breathAt(s % 10),
      k = +calm.value;
    const [x, y] = arcPt(b.phi, 115);
    ball.setAttribute("cx", x.toFixed(2));
    ball.setAttribute("cy", y.toFixed(2));
    breath.dataset.phase = b.phase;
    bar.style.transform = `scaleX(${((s % 8) / 8).toFixed(4)})`; // the calibration line fills in 8 s
    scale.style.setProperty(
      "--x",
      (0.5 - 0.5 * Math.cos((Math.PI * 2 * s) / 8)).toFixed(3),
    );
    if (L.w !== L.cv.clientWidth) {
      L.fx.start(L.cv, L.style, L.origin); // first frame, a new style, or the tile was resized
      L.w = L.cv.clientWidth;
    }
    // the presets' numbers are for a whole phone screen: scaled to the tile's area
    const boost = Math.min(1, (L.cv.width * L.cv.height * 2.2) / (420 * 880));
    L.fx.update(dt, k, k, b.fill, true, boost);
  }
  const loop = (now) => {
    frame(now, Math.min(0.05, (now - last) / 1000));
    last = now;
    raf = requestAnimationFrame(loop);
  };
  // Reduce Motion: one settled frame, nothing moving
  const still = () => {
    for (let i = 0; i < 40; i++) frame(t0 + 2000, 0.05);
  };
  const run = () => {
    cancelAnimationFrame(raf);
    if (reduce.matches) still();
    else {
      last = performance.now();
      raf = requestAnimationFrame(loop);
    }
  };
  reduce.addEventListener("change", run);
  calm.addEventListener("input", () => reduce.matches && still());
  $("ds-chips-parts").addEventListener(
    "click",
    () => reduce.matches && still(),
  );
  run();
}

renderColours();
renderType();
renderIcons();
components();
drawArcs();
animate(particles());
