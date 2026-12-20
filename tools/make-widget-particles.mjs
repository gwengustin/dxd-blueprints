// Writes the home screen widget's particles (android/app/src/main/res/drawable/widget_fx_<preset>.xml): one
// animated vector per preset of src/shared/particles.js, a neutral loop (not driven by the biodata), in a
// 100 × 100 square (the widget's square, its circle of radius 36 in the middle, BreatheWidget.java).
// Shown by a ProgressBar (its indeterminate drawable is the only drawable a widget animates by itself).
// Seeded: the same files each time. Usage, from the project root: node tools/make-widget-particles.mjs
import { writeFileSync } from "node:fs";

const OUT = "android/app/src/main/res/drawable/";

// a seeded random (mulberry32), one per preset
function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const f = (v) => +v.toFixed(2);
const hex = (rgb, a = 1) =>
  "#" + [Math.round(a * 255), ...rgb.split(",").map(Number)].map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase();
const circle = (r) => `M${f(-r)},0 a${f(r)},${f(r)} 0 1,0 ${f(2 * r)},0 a${f(r)},${f(r)} 0 1,0 ${f(-2 * r)},0`;
// fainter towards the square's sides, so that nothing stops at its edges
const sideFade = (x) => Math.max(0.15, 1 - ((x - 50) / 48) ** 2);

// the widget's look of each preset (colours from particles.js; fewer, a calm and steady state)
const PRESETS = {
  fireflies: { kind: "glow", n: 12, color: "255,232,160", r: [2.2, 3.6], wander: 7 },
  orbs: { kind: "glow", n: 10, color: "190,225,255", r: [2.6, 4.2], wander: 4, rise: [16, 26] },
  sparks: { kind: "glow", n: 12, color: "255,160,70", tones: ["255,160,70", "255,122,52", "255,200,112"], r: [1.6, 2.8], wander: 5, rise: [6, 10] },
  snow: { kind: "flake", n: 24, color: "240,244,250", r: [0.7, 1.6], fall: [9, 15], wander: 3 },
  rain: { kind: "drop", n: 20, color: "200,212,235", fall: [1.1, 1.6] },
  bubbles: { kind: "bubble", n: 10, color: "140,240,230", r: [1, 2.2], rise: [10, 16], wander: 3 },
  leaves: { kind: "leaf", n: 6, tones: ["214,140,70", "196,98,48", "226,172,84", "168,92,52", "206,122,44"], r: [2.2, 3.2], fall: [11, 16] },
};

// an animator: from → to, or keyframes [[fraction, value]…]
function anim(prop, ms, { from, to, keys, reverse = false, offset = 0, linear = false }) {
  const head = `android:duration="${Math.round(ms)}" android:repeatCount="infinite"${reverse ? ' android:repeatMode="reverse"' : ""}${offset ? ` android:startOffset="${Math.round(offset)}"` : ""} android:interpolator="@android:interpolator/${linear ? "linear" : "accelerate_decelerate"}"`;
  if (!keys) return `<objectAnimator android:propertyName="${prop}" android:valueFrom="${f(from)}" android:valueTo="${f(to)}" android:valueType="floatType" ${head} />`;
  const k = keys.map(([fr, v]) => `<keyframe android:fraction="${f(fr)}" android:value="${f(v)}" />`).join("");
  return `<objectAnimator ${head}><propertyValuesHolder android:propertyName="${prop}" android:valueType="floatType">${k}</propertyValuesHolder></objectAnimator>`;
}
const target = (name, animators) =>
  `  <target android:name="${name}"><aapt:attr name="android:animation"><set>${animators.join("")}</set></aapt:attr></target>`;
// a soft glow: the colour in the middle, nothing at its edge (no hard halo)
const glowFill = (rgb, r) =>
  `<aapt:attr name="android:fillColor"><gradient android:type="radial" android:centerX="0" android:centerY="0" android:gradientRadius="${f(r)}"><item android:offset="0" android:color="${hex(rgb)}" /><item android:offset="0.25" android:color="${hex(rgb, 0.6)}" /><item android:offset="1" android:color="${hex(rgb, 0)}" /></gradient></aapt:attr>`;

function make(id, P, rnd) {
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const range = ([a, b]) => a + rnd() * (b - a);
  const shapes = [],
    targets = [];
  for (let i = 0; i < P.n; i++) {
    const g = `p${i}`,
      s = `${g}s`,
      rgb = P.tones ? pick(P.tones) : P.color;
    if (P.kind === "glow" && !P.rise) {
      // wandering where it is, around the circle, glowing slowly
      const a = rnd() * 2 * Math.PI,
        d = 8 + rnd() * 34,
        x = 50 + d * Math.cos(a),
        y = 50 + d * Math.sin(a),
        r = range(P.r),
        peak = 0.9 * sideFade(x) * sideFade(y),
        glow = 3000 + rnd() * 3000;
      shapes.push(`<group android:name="${g}" android:translateX="${f(x)}" android:translateY="${f(y)}"><path android:name="${s}" android:pathData="${circle(r)}" android:fillAlpha="0">${glowFill(rgb, r)}</path></group>`);
      targets.push(
        target(g, [
          anim("translateX", 5000 + rnd() * 5000, { from: x - P.wander * rnd(), to: x + P.wander * rnd(), reverse: true }),
          anim("translateY", 5000 + rnd() * 5000, { from: y - P.wander * rnd(), to: y + P.wander * rnd(), reverse: true }),
        ]),
        target(s, [anim("fillAlpha", glow, { keys: [[0, 0.25 * peak], [0.5, peak], [1, 0.25 * peak]], offset: rnd() * glow })]),
      );
      continue;
    }
    // across the square and round again: from just outside one edge to just outside the other, fading in and
    // out (a random start: the particles come in one by one when the widget appears)
    const down = !!P.fall,
      ms = 1000 * range(P.fall || P.rise),
      offset = rnd() * ms,
      x = 12 + rnd() * 76,
      peak = sideFade(x),
      [y0, y1] = down ? [-8, 108] : [108, -8],
      fade = (top) => [[0, 0], [0.2, top], [0.8, top], [1, 0]],
      moves = [anim("translateY", ms, { from: y0, to: y1, offset, linear: true })];
    if (P.kind === "leaf") moves.push(anim("translateX", ms, { from: x - 8, to: x + 12, offset, linear: true }));
    else if (P.wander) moves.push(anim("translateX", 3000 + rnd() * 3000, { from: x - P.wander, to: x + P.wander, reverse: true }));
    let shape, alpha;
    if (P.kind === "drop") {
      // a thin streak, straight down
      const len = 4 + rnd() * 3;
      shape = `<path android:name="${s}" android:pathData="M0,0 L0,${f(len)}" android:strokeColor="${hex(rgb)}" android:strokeWidth="0.35" android:strokeLineCap="round" android:strokeAlpha="0" />`;
      alpha = anim("strokeAlpha", ms, { keys: fade(0.45 * peak), offset, linear: true });
    } else if (P.kind === "bubble") {
      // a rim and a small reflection
      const r = range(P.r);
      shape =
        `<path android:name="${s}" android:pathData="${circle(r)}" android:strokeColor="${hex(rgb)}" android:strokeWidth="0.3" android:strokeAlpha="0" />` +
        `<group android:translateX="${f(-r * 0.45)}" android:translateY="${f(-r * 0.4)}"><path android:name="${s}h" android:pathData="${circle(r * 0.25)}" android:fillColor="#FFFFFF" android:fillAlpha="0" /></group>`;
      alpha = anim("strokeAlpha", ms, { keys: fade(0.7 * peak), offset, linear: true });
      targets.push(target(`${s}h`, [anim("fillAlpha", ms, { keys: fade(0.5 * peak), offset, linear: true })]));
    } else if (P.kind === "leaf") {
      // a leaf turning slowly as it falls
      const r = range(P.r),
        w = r * 0.55;
      shape = `<group android:name="${g}r" android:rotation="${f(rnd() * 360)}"><path android:name="${s}" android:pathData="M0,${f(-r)} C${f(w)},${f(-r * 0.4)} ${f(w)},${f(r * 0.4)} 0,${f(r)} C${f(-w)},${f(r * 0.4)} ${f(-w)},${f(-r * 0.4)} 0,${f(-r)} Z" android:fillColor="${hex(rgb)}" android:fillAlpha="0" /></group>`;
      alpha = anim("fillAlpha", ms, { keys: fade(0.85 * peak), offset, linear: true });
      const spin = 4000 + rnd() * 4000;
      targets.push(target(`${g}r`, [anim("rotation", spin, { from: -50, to: 50, reverse: true })]));
    } else {
      // a soft dot: a snowflake, or a glow rising (orbs, embers)
      const r = range(P.r);
      shape = `<path android:name="${s}" android:pathData="${circle(r)}" android:fillAlpha="0">${glowFill(rgb, r)}</path>`;
      alpha = anim("fillAlpha", ms, { keys: fade((P.kind === "flake" ? 0.8 : 0.9) * peak), offset, linear: true });
    }
    shapes.push(`<group android:name="${g}" android:translateX="${f(x)}" android:translateY="${f(y0)}">${shape}</group>`);
    targets.push(target(g, moves), target(s, [alpha]));
  }
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- Generated by tools/make-widget-particles.mjs: the widget's "${id}" particles, a neutral loop -->
<animated-vector xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:aapt="http://schemas.android.com/aapt">
  <aapt:attr name="android:drawable">
    <vector android:width="100dp" android:height="100dp" android:viewportWidth="100" android:viewportHeight="100">
      ${shapes.join("\n      ")}
    </vector>
  </aapt:attr>
${targets.join("\n")}
</animated-vector>
`;
}

let seed = 7;
for (const [id, P] of Object.entries(PRESETS)) {
  writeFileSync(OUT + `widget_fx_${id}.xml`, make(id, P, seeded(seed++)));
  console.log(`widget_fx_${id}.xml`);
}
