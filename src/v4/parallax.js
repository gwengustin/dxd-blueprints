/* Parallax scenes (the Parallax track): flat pictures in layers that scroll at their own depth, and glowing sparks drifting up
 * between them. Used by the game page (src/game.js) and by the Parallax game choice's Hollow Knight tile (src/main.js).
 * The pictures are the person's local files in public/v4/assets/places/ (git-ignored), built from the Parallax
 * folder by tools/make-parallax.py. If a file is missing, its layer is left out.
 *
 * A scene is a bounded world: the camera stops at its edges. Its layers, far → near:
 * - depth = parallax (1 = the ground: its width is the world's width, in screen heights)
 * - zoom = height × screen height, focusY = point of the picture at mid-screen; the layer is centred when the
 *   camera is in the middle of the walk, and enlarged if it would not cover the screen over the whole walk
 * - repeat: "mirror" tiles it from the world's left edge instead (every other copy mirrored, so the edges always
 *   meet), its top at y (share of the screen height)
 * - x: a single object instead (a post…): its centre at x (world units) when the camera is in the middle of the
 *   walk, height zoom, its top at y, or standing on the screen's bottom edge without y (so it never floats)
 * - front: drawn over the character
 * - falls: parts of the picture animated in place (its waterfalls): each one a strip of frames (one loop, played
 *   with a blend from frame to frame), box = [x, y, w, h] in pixels of the picture
 * - rain: the picture is a strip of frames tiled over the screen at its depth (size and step × screen height,
 *   rows from top), each tile on its own frame, played at fps
 * - glass: a strip of frames tiled under the layer over box (pixels of the picture, frames shown at scale × the
 *   picture's pixels): only the layer's transparent parts (window panes) show it; over.box: also drawn over the
 *   layer there, through the over.mask picture (glass painted in the picture) */

import { smooth } from "../shared/biodata.js";

const HS = "v4/assets/places/hot-spring-parallax/",
  CT = "v4/assets/places/city-parallax/",
  CL = "v4/assets/places/cliffs-parallax/";
export const SCENES = {
  // the Hot Spring cave: the skulls far behind, the spring and its bench as the ground, the cave in front
  "hot-spring": {
    width: 2.67, // until the ground picture is loaded
    layers: [
      {
        src: HS + "background.jpg",
        depth: 0.45,
        zoom: 1.3,
        focusY: 0.55,
        // the falls play the game's waterfall frames (boxes as FALLS in tools/make-parallax.py)
        falls: {
          src: [1, 2, 3, 4].map((i) => HS + `falls-${i}.jpg`),
          boxes: [[160, 352, 88, 200], [296, 376, 136, 248], [664, 520, 144, 236], [952, 400, 112, 224]],
          frames: 8,
          loop: 1, // seconds
        },
      },
      { src: HS + "water.png", depth: 1, zoom: 1.5, focusY: 0.617 },
      { src: HS + "cave-top.png", depth: 1.15, zoom: 0.67, y: -0.04, repeat: "mirror", front: true },
      { src: HS + "cave-bottom.png", depth: 1.2, zoom: 0.275, y: 0.86, repeat: "mirror", front: true },
    ],
    sparks: 70,
  },
  // City of Tears, with Quirrel: the city in the rain far behind, the hall and its bench (Quirrel sits on it) as the
  // ground, a post in front. The hall ends at mid-screen on the right: the city in the rain beyond it
  city: {
    width: 2.56,
    openRight: 0.08, // the character walks towards the hall's right edge: it stops this far from it (a step back from the drop)
    layers: [
      { src: CT + "background.jpg", depth: 0.4, zoom: 1.3, focusY: 0.5 },
      // the rain outside, behind the hall: seen through its windows and past its right edge
      { src: CT + "rain-outside.png", depth: 0.8, rain: { frames: 6, fps: 12, size: 0.55, step: 0.3, top: -0.08, rows: 2, alpha: 0.85 } },
      {
        src: CT + "hall.png",
        depth: 1,
        zoom: 1.6,
        focusY: 0.548,
        // drops running down the glass: drawn under the hall over its windows' rows, so only the panes show them;
        // over it on the glass column at the right end (painted, not see-through), through its mask
        glass: {
          src: CT + "rain-window.png",
          frames: 9,
          fps: 10,
          scale: 0.67,
          alpha: 0.55,
          box: [80, 150, 1070, 412],
          over: { box: [1170, 100, 100, 465], mask: CT + "rain-glass-mask.png" }, // box: GLASS_BOX in tools/make-parallax.py
        },
      },
      { src: CT + "post.png", depth: 1.25, x: 1.1, zoom: 0.42, front: true },
    ],
    sparks: 0, // no floating lights here: the rain instead
  },
  // Howling Cliffs (dizziness): the shells in the fog far behind, the cliff with its lamp on the right
  cliffs: {
    width: 2.67,
    layers: [
      { src: CL + "background.jpg", depth: 0.4, zoom: 1.3, focusY: 0.5 },
      { src: CL + "cliff.png", depth: 1, zoom: 1.5, focusY: 0.44 },
    ],
    sparks: 45,
    ground: 0.7, // the cliff's top (its rope rim), share of the screen height
    edge: 0.68, // where its top ends on the left (share of the world width): the jump
  },
};

const loadImg = (src) =>
  new Promise((ok) => {
    const im = new Image();
    im.onload = () => ok(im);
    im.onerror = () => ok(null);
    im.src = src;
  });

// loads a scene: { layers (with their pictures), sparks, w = world width (screen heights) }
export async function loadScene(def) {
  const layers = (
    await Promise.all(
      def.layers.map(async (l) => ({
        ...l,
        img: await loadImg(l.src),
        parts: l.falls && (await Promise.all(l.falls.src.map(loadImg))).map((img, i) => img && { img, box: l.falls.boxes[i] }),
        glassImg: l.glass && (await loadImg(l.glass.src)),
        glassMask: l.glass?.over && (await loadImg(l.glass.over.mask)),
      })),
    )
  ).filter((l) => l.img);
  const g = layers.find((l) => l.depth === 1);
  return {
    def,
    layers,
    w: g ? (g.zoom * g.img.width) / g.img.height : def.width,
    sparks: layers.length ? makeSparks(def.sparks || 0) : [],
  };
}

// how far the camera goes (world units, left edge of the screen): to the world's right edge, or, if the world
// opens on the right, until its edge is in the middle of the screen
const camMax = (s, viewW) => s.w - viewW + (s.def?.openRight ? viewW / 2 : 0);

// camera (world units, left edge of the screen) centred on x, stopped at the world's edges (centred if the
// screen is wider than the world). A world open on the right: over the last stretch the camera gets ahead of
// the character, so that the ground's edge reaches mid-screen when the character stops (openRight from it)
export function sceneCam(s, x, viewW) {
  const open = s.def?.openRight || 0;
  if (s.w <= viewW && !open) return (s.w - viewW) / 2;
  if (open) x += open * smooth(s.w - viewW, s.w - open, x);
  return Math.max(0, Math.min(camMax(s, viewW), x - viewW / 2));
}

// draws the layers on one side of the character (front = over it), the sparks between them.
// glow 0 → 1: the place lights up (the sparks shine a little more)
export function drawScene(ctx, W, H, s, cam, now, front, glow = 0) {
  const viewW = W / H,
    mid = camMax(s, viewW) / 2; // the camera in the middle of the walk: the layers are centred there
  let d0 = front ? 1 : 0;
  for (const l of s.layers) {
    if (!!l.front !== front) continue;
    drawSparks(ctx, W, H, s.sparks, cam, now, d0, l.depth, glow);
    d0 = l.depth;
    const a = l.img.width / l.img.height;
    if (l.rain) drawRain(ctx, W, H, l, cam, now);
    else if (l.x != null) {
      const h = l.zoom * H,
        w = h * a;
      ctx.drawImage(l.img, (l.x - mid - (cam - mid) * l.depth) * H - w / 2, l.y != null ? l.y * H : H - h, w, h);
    } else if (l.repeat) {
      const h = l.zoom * H,
        w = h * a,
        x0 = -cam * l.depth * H;
      for (let k = Math.floor(-x0 / w), x = x0 + k * w; x < W; k++, x += w) {
        ctx.save();
        ctx.translate(k % 2 ? x + w : x, l.y * H);
        if (k % 2) ctx.scale(-1, 1);
        ctx.drawImage(l.img, 0, 0, w, h);
        ctx.restore();
      }
    } else {
      // the ground keeps its size (the character walks on it; past its edge in an open world: the layers behind)
      const travel = 2 * Math.max(0, mid) * l.depth,
        h = (l.depth === 1 ? l.zoom : Math.max(l.zoom, (viewW + travel) / a)) * H,
        w = h * a,
        cx = (s.w / 2 - mid - (cam - mid) * l.depth) * H;
      if (l.glassImg) drawGlass(ctx, l, cx - w / 2, H / 2 - l.focusY * h, h / l.img.height, now);
      ctx.drawImage(l.img, cx - w / 2, H / 2 - l.focusY * h, w, h);
      if (l.glassImg && l.glassMask) drawGlassOver(ctx, l, cx - w / 2, H / 2 - l.focusY * h, h / l.img.height, now);
      if (l.parts) drawFalls(ctx, l, cx - w / 2, H / 2 - l.focusY * h, h / l.img.height, now);
    }
  }
  drawSparks(ctx, W, H, s.sparks, cam, now, d0, front ? Infinity : 1, glow);
}

// the animated parts of a layer drawn at (x, y), scale = screen pixels per pixel of the picture
function drawFalls(ctx, l, x, y, scale, now) {
  const { frames, loop } = l.falls,
    f = ((now / 1000 / loop) % 1) * frames,
    k = Math.floor(f);
  for (const fall of l.parts) {
    if (!fall) continue;
    const [bx, by, bw, bh] = fall.box,
      dx = x + bx * scale,
      dy = y + by * scale;
    ctx.drawImage(fall.img, k * bw, 0, bw, bh, dx, dy, bw * scale, bh * scale);
    ctx.globalAlpha = f - k; // blended into the next frame
    ctx.drawImage(fall.img, ((k + 1) % frames) * bw, 0, bw, bh, dx, dy, bw * scale, bh * scale);
    ctx.globalAlpha = 1;
  }
}

// the game's rain frames, played as they are (no blend between frames: the streaks would double)
const frameAt = (now, fps, frames, offset) => (Math.floor((now / 1000) * fps) + offset) % frames;

// rain layer: its frames tiled over the screen, overlapping (their edges fade out), scrolling at the layer's depth
function drawRain(ctx, W, H, l, cam, now) {
  const { frames, fps, size, step, top, rows, alpha } = l.rain,
    fw = l.img.width / frames,
    fh = l.img.height,
    s = size * H,
    d = step * H,
    x0 = -cam * l.depth * H;
  ctx.globalAlpha = alpha;
  for (let k = Math.floor((-x0 - s) / d); x0 + k * d < W; k++)
    for (let j = 0; j < rows; j++) {
      const n = k * 7 + j * 3, // each tile on its own frame, a little shifted so the tiling does not show
        x = x0 + k * d + (((n * 37) % 11) / 11 - 0.5) * 0.25 * d,
        y = (top + j * step * 1.4) * H + (((n * 53) % 7) / 7 - 0.5) * 0.2 * d,
        f = frameAt(now, fps, frames, ((n % frames) + frames) % frames);
      ctx.drawImage(l.img, f * fw, 0, fw, fh, x, y, s, s);
    }
  ctx.globalAlpha = 1;
}

// drops on the glass: the frames tiled from (x0, y0) over w × h on g (scale: screen px per picture px)
function tileGlass(g, l, x0, y0, w, h, scale, now, seed) {
  const { frames, fps, scale: fs } = l.glass,
    im = l.glassImg,
    fw = im.width / frames,
    fh = im.height,
    tw = fw * fs * scale,
    th = fh * fs * scale;
  for (let i = 0, tx = x0; tx < x0 + w; i++, tx += tw)
    for (let j = 0, ty = y0; ty < y0 + h; j++, ty += th)
      g.drawImage(im, frameAt(now, fps, frames, (i * 4 + j * 5 + seed) % frames) * fw, 0, fw, fh, tx, ty, tw + 0.5, th + 0.5);
}

// under the layer, over its box (x, y: the layer's top left on screen): only its see-through panes show the drops
function drawGlass(ctx, l, x, y, scale, now) {
  const [bx, by, bw, bh] = l.glass.box.map((v) => v * scale);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + bx, y + by, bw, bh);
  ctx.clip();
  ctx.globalAlpha = l.glass.alpha;
  tileGlass(ctx, l, x + bx, y + by, bw, bh, scale, now, 0);
  ctx.restore();
}

// over the layer: glass painted in the picture (not see-through), the drops kept to it by the mask
let glassOff = null;
function drawGlassOver(ctx, l, x, y, scale, now) {
  const [bx, by, bw, bh] = l.glass.over.box.map((v) => v * scale),
    w = Math.ceil(bw),
    h = Math.ceil(bh);
  if (w < 1 || h < 1) return;
  glassOff ??= document.createElement("canvas");
  if (glassOff.width !== w || glassOff.height !== h) (glassOff.width = w), (glassOff.height = h);
  const g = glassOff.getContext("2d");
  g.globalCompositeOperation = "source-over";
  g.clearRect(0, 0, w, h);
  tileGlass(g, l, 0, 0, w, h, scale, now, 2);
  g.globalCompositeOperation = "destination-in";
  g.drawImage(l.glassMask, 0, 0, w, h);
  ctx.globalAlpha = l.glass.alpha;
  ctx.drawImage(glassOff, x + bx, y + by);
  ctx.globalAlpha = 1;
}

/* sparks: soft dots of light drifting up slowly at several depths (most far and small, a few near, larger and
   out of focus); they twinkle slowly, with no flashing */
let DOT = null;
function dot() {
  if (DOT) return DOT;
  DOT = document.createElement("canvas");
  DOT.width = DOT.height = 64;
  const g = DOT.getContext("2d"),
    r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,255,255,1)");
  r.addColorStop(0.15, "rgba(236,242,255,0.95)");
  r.addColorStop(0.4, "rgba(180,200,255,0.3)");
  r.addColorStop(1, "rgba(160,180,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return DOT;
}
function makeSparks(n) {
  return Array.from({ length: n }, () => {
    const z = Math.random() ** 1.6; // 0 = far … 1 = near
    return {
      depth: 0.5 + 0.85 * z, // from behind the ground to past the front layers
      x: Math.random(),
      y: Math.random(),
      r: 0.006 + 0.03 * z * z, // glow radius × screen height
      a: 0.55 + 0.35 * Math.random() - 0.3 * z, // the near ones dimmer (out of focus)
      rise: 0.006 + 0.012 * Math.random(), // screen heights per second: a minute or more to cross the screen
      ph: Math.random() * 7,
      tw: 0.25 + 0.5 * Math.random(), // slow twinkle (rad/s)
    };
  }).sort((p, q) => p.depth - q.depth);
}
function drawSparks(ctx, W, H, sparks, cam, now, from, to, glow) {
  const t = now / 1000,
    span = W + 0.2 * H, // they wrap around just outside the screen
    im = dot();
  ctx.globalCompositeOperation = "lighter";
  for (const p of sparks) {
    if (p.depth < from || p.depth >= to) continue;
    const u = (((p.y - t * p.rise) % 1) + 1) % 1, // 1 = bottom → 0 = top
      sway = Math.sin(t * 0.3 + p.ph) * 0.015 * H,
      x = ((((p.x * span - cam * H * p.depth + sway) % span) + span) % span) - 0.1 * H,
      y = (0.08 + 0.92 * u) * H,
      r = p.r * H;
    ctx.globalAlpha =
      p.a * (0.65 + 0.35 * Math.sin(t * p.tw + p.ph)) * smooth(0, 0.2, u) * (1 - smooth(0.9, 1, u)) * (0.8 + 0.2 * glow);
    ctx.drawImage(im, x - r, y - r, 2 * r, 2 * r);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
}
