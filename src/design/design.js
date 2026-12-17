/* The design system page (design-system.html): the app's own styles and particles, laid out as a reference.
 * Nothing here is a copy of a value where the app has a class: the samples use the app's classes and the
 * text levels' numbers are read from them (getComputedStyle). */
import "../shared/style.css";
import "../v2/create.css";
import "./design.css";
import { PARTICLE_STYLES, createParticles } from "../shared/particles.js";

const $ = (id) => document.getElementById(id);

/* ---------- Text levels ---------- */
// [name, where it is used, the sample's markup (the app's class or element; ds-t-* for the ones the app styles by id)]
const LEVELS = [
  ["title", "One per list screen", `<h1>Choose your refuge</h1>`],
  ["cue large", "“Guided breathing” along the refuge home's circle", `<span class="ds-t-cue-large">Guided breathing</span>`],
  ["cue", "Words inside the circle: Breathe in / out, Start breathing", `<span class="ds-t-cue">Breathe in</span>`],
  ["button", "Pill buttons", `<span class="ds-t-button">I feel good</span>`],
  ["row", "A list row's name", `<span class="row-btn ds-bare"><span class="k">Music</span></span>`],
  ["sub", "The line under a title", `<p class="sub">Breathe to reach it</p>`],
  ["label", "A row's value", `<span class="row-btn ds-bare"><span class="v">Choose</span></span>`],
  ["arc cue", "Cues along the arcs in a session", `<span class="ds-t-arc-cue">Breathe out</span>`],
  ["hint", "How-to lines, centred", `<span class="ds-t-hint">Drag the picture to move it, pinch to zoom, tap it to change it</span>`],
  ["overline", "Section labels above chips", `<p class="pick-title">Breathing sound</p>`],
  ["chip", "A chip's word", `<span class="chip">campfire</span>`],
  ["circle label", "“Change refuge” along the circle's edge", `<span class="ds-t-circle-label">Change refuge</span>`],
];
// "rgb(238, 238, 238)" → "#eeeeee", "rgba(255, 255, 255, 0.85)" → "#ffffff 85 %"
function hex(c) {
  const [r, g, b, a] = c.match(/[\d.]+/g).map(Number);
  const h = "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");
  return a == null || a === 1 ? h : `${h} ${Math.round(a * 100)} %`;
}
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
      row.querySelector(".ds-px").textContent = `${cs.fontSize} / ${cs.fontWeight}${ls} · ${hex(cs.color)}`;
    });
  spec();
  document.fonts?.ready.then(spec);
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

/* ---------- Sliders ---------- */
function sliders() {
  document.querySelectorAll(".ds-stack .vol").forEach((s) => {
    const v = s.nextElementSibling;
    const show = () => (v.textContent = Math.round(s.value * 100) + " %");
    s.addEventListener("input", show);
    show();
  });
}

/* ---------- Particles: one tile per preset, with the breathing circle they come out of ---------- */
const IN = 0.4, // the inhale's share of the circle (4 s in / 6 s out, src/shared/app.js)
  GAP = 0.2; // half of each gap (rad)
const arcPt = (phi, r) => [150 - r * Math.sin(phi), 150 + r * Math.cos(phi)];
function arcPath(a, b, r = 115) {
  const [x1, y1] = arcPt(a, r),
    [x2, y2] = arcPt(b, r);
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${b - a > Math.PI ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}
function particles() {
  const m = 2 * Math.PI * IN,
    layers = PARTICLE_STYLES.map((style) => {
      const t = document.createElement("div");
      t.className = "ds-tile";
      t.innerHTML = `<canvas></canvas><svg viewBox="0 0 300 300" aria-hidden="true"><path class="arc" d="${arcPath(GAP, m - GAP)}"/><path class="arc" d="${arcPath(m + GAP, 2 * Math.PI - GAP)}"/></svg><span class="ds-tile-name">${style}</span>`;
      $("ds-parts").appendChild(t);
      const cv = t.querySelector("canvas"),
        svg = t.querySelector("svg");
      // the drawn circle (r 115 of the svg's 300), as circleOrigin in src/v2/create.js
      const origin = () => {
        const c = cv.getBoundingClientRect(),
          r = svg.getBoundingClientRect();
        return { x: r.left + r.width / 2 - c.left, y: r.top + r.height / 2 - c.top, r: (r.width * 115) / 300, gaps: [0, m], half: GAP };
      };
      return { fx: createParticles(), cv, style, origin, w: 0 };
    });
  const calm = $("ds-calm"),
    reduce = matchMedia("(prefers-reduced-motion: reduce)"),
    t0 = performance.now();
  let raf = 0,
    last = t0;
  function frame(now, dt) {
    const t = ((now - t0) / 1000) % 10,
      fill = t < 4 ? 0.5 - 0.5 * Math.cos((Math.PI * t) / 4) : 0.5 + 0.5 * Math.cos((Math.PI * (t - 4)) / 6),
      k = +calm.value;
    for (const L of layers) {
      if (L.w !== L.cv.clientWidth) {
        L.fx.start(L.cv, L.style, L.origin); // first frame, or the tile was resized
        L.w = L.cv.clientWidth;
      }
      // the presets' numbers are for a whole phone screen: scaled to the tile's area
      const boost = Math.min(1, (L.cv.width * L.cv.height * 2.2) / (420 * 880));
      L.fx.update(dt, k, k, fill, true, boost);
    }
  }
  const loop = (now) => {
    frame(now, Math.min(0.05, (now - last) / 1000));
    last = now;
    raf = requestAnimationFrame(loop);
  };
  // Reduce Motion: one settled frame, nothing moving
  const still = () => {
    for (let i = 0; i < 40; i++) frame(performance.now(), 0.05);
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
chips("ds-chips-parts", [...PARTICLE_STYLES, "none"], "fireflies");
chips("ds-chips-voices", ["wind", "cave", "spring", "dusk", "meadow", "campfire", "snow", "forest", "reef", "aurora"], "wind");
sliders();
particles();
