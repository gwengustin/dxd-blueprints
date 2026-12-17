/* The design system page (design-system.html): the app's own styles, particles and data, laid out as a reference.
 * Nothing here is a copy of a value where the app has a class or an id: the samples use them, the colours and
 * the text levels' numbers are read from them (getComputedStyle), the lists come from the app's data. */
import "../shared/style.css";
import "../v2/create.css";
import "./design.css";
import { PARTICLE_STYLES, createParticles } from "../shared/particles.js";
import {
  EXERCISE_AFTER,
  EXERCISE_WARNING,
  SYMPTOMS,
} from "../shared/symptoms.js";
import { WORLDS, gamePhoto } from "../shared/worlds.js";
import { SOURCE_ICONS } from "../v2/icons.js";

const $ = (id) => document.getElementById(id);
const PHOTO = "./shared/games/hkc.jpg"; // the refuge shown behind the samples (City of Tears)

// "rgb(238, 238, 238)" → "#eeeeee", "rgba(255, 255, 255, 0.85)" → "#ffffff 85 %"
function hex(c) {
  const [r, g, b, a] = c.match(/[\d.]+/g).map(Number);
  const h =
    "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");
  return a == null || a === 1 ? h : `${h} ${Math.round(a * 100)} %`;
}

/* ---------- Colours: the app's 5 tokens and its glow (:root in src/shared/style.css) ---------- */
const COLOURS = [
  ["--c-black", "black", "Every screen's background"],
  [
    "--c-white",
    "white",
    "Titles, texts, selected, lines of the circle and buttons",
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
    let v = root.getPropertyValue(token).trim();
    const c = /^\d/.test(v) ? `rgb(${v})` : v; // the glow is an r, g, b triplet
    const row = document.createElement("div");
    row.className = "ds-colour";
    row.innerHTML = `<span class="ds-swatch" style="background:${c}"></span><b>${name} · ${/^\d/.test(v) ? hex(c) : v}</b><span>${use} · <code>${token}</code></span>`;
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

/* ---------- Icons: taken from the buttons on this page, and the music sources' marks ---------- */
function renderIcons() {
  const box = $("ds-icons");
  const add = (name, svg) => {
    if (!svg) return;
    const s = svg.cloneNode(true);
    s.querySelectorAll(".strike").forEach((p) => p.remove());
    const d = document.createElement("div");
    d.className = "ds-ic";
    d.innerHTML = `<span class="ds-ic-box"></span><span>${name}</span>`;
    d.firstChild.appendChild(s);
    box.appendChild(d);
  };
  const svgOf = (sel) => document.querySelector(sel + " svg");
  add("back", svgOf("#back-btn"));
  add("settings", svgOf("#gear"));
  add("vibration", svgOf("#q-vibe"));
  add("music", svgOf('.q-btn[aria-label="Music"]'));
  add("breathing sound", svgOf('.q-btn[aria-label="Breathing sound"]'));
  add("volume", svgOf(".vol-row"));
  add("search", svgOf(".search"));
  const play = svgOf("#pic-play");
  for (const k of ["play", "pause"]) {
    const s = play.cloneNode(true);
    s.querySelector(k === "play" ? ".pause" : ".play").remove();
    s.querySelector("path").removeAttribute("class");
    if (k === "play") s.querySelector("path").style.fill = "currentColor";
    add(k, s);
  }
  const names = {
    file: "a file",
    builtin: "ambient sounds",
    none: "no music",
    spotify: "Spotify",
    apple: "Apple Music",
    ytmusic: "YouTube Music",
  };
  for (const [id, html] of Object.entries(SOURCE_ICONS)) {
    const t = document.createElement("template");
    t.innerHTML = html;
    add(names[id], t.content.firstElementChild);
  }
}

/* ---------- Buttons: the ones that change state ---------- */
function buttons() {
  $("pic-play").addEventListener("click", () => {
    const on = $("screen-picture").classList.toggle("playing");
    $("pic-play").setAttribute(
      "aria-label",
      on ? "Pause the preview" : "Play the preview",
    );
  });
  $("q-vibe").addEventListener("click", (e) => {
    const on = e.currentTarget.classList.toggle("on");
    e.currentTarget.setAttribute("aria-pressed", on);
  });
}

/* ---------- Chips ---------- */
function chips(id, words, on) {
  const box = $(id);
  const draw = () => {
    box.innerHTML = "";
    for (const w of words) {
      const b = document.createElement("button");
      b.className = "chip" + (w === on ? " on" : "");
      b.setAttribute("aria-pressed", w === on);
      b.textContent = w;
      b.addEventListener("click", () => {
        on = w;
        draw();
      });
      box.appendChild(b);
    }
  };
  draw();
}

/* ---------- Lists: the app's own data ---------- */
function lists() {
  // symptoms: two chosen, tap to choose or take out
  const chosen = new Set(SYMPTOMS.slice(0, 2).map((s) => s.id));
  const drawSymptoms = () => {
    const box = $("ds-symptoms");
    box.innerHTML = "";
    for (const sy of SYMPTOMS) {
      const b = document.createElement("button");
      b.className = "row-btn symptom" + (chosen.has(sy.id) ? "" : " off");
      b.setAttribute("aria-pressed", chosen.has(sy.id));
      b.innerHTML = `<span class="badge"></span><span class="k">${sy.name}</span>`;
      b.addEventListener("click", () => {
        chosen.has(sy.id) ? chosen.delete(sy.id) : chosen.add(sy.id);
        drawSymptoms();
      });
      box.appendChild(b);
    }
  };
  drawSymptoms();
  // music sources (as the app's sourceRow)
  for (const [id, name, note] of [
    ["none", "No music", "Only the breathing sound"],
    ["file", "A file on this phone", "MP3, M4A, WAV…"],
    ["spotify", "Spotify", "Connect your account"],
  ])
    $("ds-sources").insertAdjacentHTML(
      "beforeend",
      `<button class="row-btn"><span class="badge">${SOURCE_ICONS[id]}</span><span class="k">${name}<small>${note}</small></span><span class="chev">›</span></button>`,
    );
  // Face my symptoms (as the app's renderFace)
  for (const sy of SYMPTOMS.slice(0, 2))
    $("ds-face").insertAdjacentHTML(
      "beforeend",
      `<button class="row-btn"><span class="k">${sy.name}</span><span class="v">${sy.exercise.title}</span><span class="chev">›</span></button>`,
    );
  // search results (as the app's showResults)
  [
    ["City of Tears", "2:58"],
    ["Greenpath", "3:37"],
  ].forEach(([title, dur], i) =>
    $("ds-tracks").insertAdjacentHTML(
      "beforeend",
      `<button class="row-btn track"><span class="n">${i + 1}</span><span class="k">${title}<small>Christopher Larkin</small></span><span class="dur">${dur}</span></button>`,
    ),
  );
  $("ds-connect-badge").innerHTML = SOURCE_ICONS.spotify;
}

/* ---------- Sliders and progress ---------- */
function sliders() {
  document.querySelectorAll("#s-sliders .vol-row").forEach((row) => {
    const s = row.querySelector(".vol"),
      v = row.nextElementSibling;
    const show = () => (v.textContent = Math.round(s.value * 100) + " %");
    s.addEventListener("input", show);
    show();
  });
}

/* ---------- Refuge choice (as the app's openSource) ---------- */
function refugePick() {
  const box = $("ds-pick");
  let sel = "hkc";
  const items = [
    ["own new", null, "Create a refuge", "new"],
    ["own", null, "Your refuge", "own"],
    ...WORLDS.filter(
      (w) => !(w.hidden && !w.pickOnly) && !w.custom && w.id !== "hk",
    ).map((w) => ["game", gamePhoto(w), w.name.replace(": ", "<br>"), w.id]),
  ];
  const draw = () => {
    box.innerHTML = "";
    for (const [cls, img, name, id] of items) {
      const b = document.createElement("button");
      b.className = "rp " + cls + (id === sel ? " selected" : "");
      b.innerHTML = `<span class="ph">${img ? `<img alt="" src="${img}">` : ""}</span><span class="name">${name}</span>`;
      if (id !== "new")
        b.addEventListener("click", () => {
          sel = id;
          draw();
        });
      box.appendChild(b);
    }
  };
  draw();
}

/* ---------- Pictures behind the samples ---------- */
function pictures() {
  document
    .querySelectorAll(".ds-pic")
    .forEach((e) => (e.style.backgroundImage = `url(${PHOTO})`));
  document
    .querySelectorAll(".ds-overlay")
    .forEach(
      (e) =>
        (e.style.backgroundImage = `linear-gradient(rgba(0, 0, 0, 0.78), rgba(0, 0, 0, 0.78)), url(${PHOTO})`),
    );
}

/* ---------- Overlays: an exercise (as the app's openExercise) ---------- */
function exercise() {
  const sy = SYMPTOMS.find((s) => s.id === "breath") || SYMPTOMS[0];
  $("ex-symptom").textContent = sy.name;
  $("ex-title").textContent = sy.exercise.title;
  $("ex-text").textContent = `${sy.exercise.text} ${EXERCISE_AFTER}`;
  $("ex-warning").textContent = EXERCISE_WARNING;
}

/* ---------- The breathing circle: arcs with their gaps (as drawArcs in src/shared/app.js) ---------- */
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

/* ---------- Particles: one tile per preset, with the breathing circle they come out of ---------- */
function particles() {
  return PARTICLE_STYLES.map((style) => {
    const t = document.createElement("div");
    t.className = "ds-tile";
    t.innerHTML = `<canvas></canvas><svg viewBox="0 0 300 300" aria-hidden="true"><path class="arc" d="${arcPath(...ARCS.in)}"/><path class="arc" d="${arcPath(...ARCS.out)}"/></svg><span class="ds-tile-name">${style}</span>`;
    $("ds-parts").appendChild(t);
    const cv = t.querySelector("canvas"),
      svg = t.querySelector("svg");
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
    return { fx: createParticles(), cv, style, origin, w: 0 };
  });
}

/* ---------- One animation loop for everything that breathes ---------- */
function animate(layers) {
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
      t = s % 10,
      b = breathAt(t),
      k = +calm.value;
    // the circle: ball and the cue under way
    const [x, y] = arcPt(b.phi, 115);
    ball.setAttribute("cx", x.toFixed(2));
    ball.setAttribute("cy", y.toFixed(2));
    breath.dataset.phase = b.phase;
    // calibration line (fills in 8 s) and the scale's dot (calm comes and goes)
    bar.style.transform = `scaleX(${((s % 8) / 8).toFixed(4)})`;
    scale.style.setProperty(
      "--x",
      (0.5 - 0.5 * Math.cos((Math.PI * 2 * s) / 8)).toFixed(3),
    );
    // particles
    for (const L of layers) {
      if (L.w !== L.cv.clientWidth) {
        L.fx.start(L.cv, L.style, L.origin); // first frame, or the tile was resized
        L.w = L.cv.clientWidth;
      }
      // the presets' numbers are for a whole phone screen: scaled to the tile's area
      const boost = Math.min(1, (L.cv.width * L.cv.height * 2.2) / (420 * 880));
      L.fx.update(dt, k, k, b.fill, true, boost);
    }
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
  run();
}

renderType();
renderIcons();
buttons();
chips("ds-chips-parts", [...PARTICLE_STYLES, "none"], "fireflies");
chips(
  "ds-chips-voices",
  [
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
  ],
  "wind",
);
lists();
sliders();
refugePick();
pictures();
exercise();
drawArcs();
animate(particles());
renderColours(); // last: read from the samples drawn above
