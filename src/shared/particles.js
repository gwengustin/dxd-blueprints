/* Particles over the refuge (breathing screen): a light layer in the mood of the place, not a game.
 * They follow the guide (rise a little on the inhale, sink on the exhale, glow with it), slow down as calm
 * comes (calm) and thin out with progress (stab). Off in the settings ("Particles"). Style "auto" picks
 * the game's preset (WORLD_PARTICLES), fireflies for any other video or picture.
 * rich (v2 only, Gwen 18.12): a softer, more real look; v1 keeps the plain dots. Lighter rain and snow, soft
 * gradient flakes, bubbles with a rim and a reflection, leaf shapes in autumn tones, soft glows; depth: the
 * near flakes, drops and bubbles are bigger, faster and clearer than the far ones. */
const PRESETS = {
  fireflies: { n: 36, color: "255,232,160", size: [1.4, 2.8], vx: [-7, 7], vy: [-7, 7], glow: true, wander: 9 },
  orbs: { n: 28, color: "190,225,255", size: [2, 4.5], vx: [-4, 4], vy: [-12, -4], glow: true, wander: 5 },
  rain: { n: 67, color: "200,212,235", size: [0.8, 1.3], vx: [0, 0], vy: [520, 720], rain: true, panic: 4, flow: true, depth: true }, // a downpour in a crisis, straight down (Gwen 17.12); 48 % of the former 140 drops, crisis included, and fainter (Gwen 18.12)
  leaves: { n: 16, color: "214,140,70", size: [4, 7], vx: [18, 40], vy: [20, 38], leaf: true, wander: 14, flow: true, tones: ["214,140,70", "196,98,48", "226,172,84", "168,92,52", "206,122,44"] }, // fall around the circle like snow (Gwen 18.12)
  sparks: { n: 40, color: "255,160,70", size: [1, 2.2], vx: [-8, 8], vy: [-45, -20], glow: true, wander: 14, ember: true, tones: ["255,160,70", "255,122,52", "255,200,112"] },
  snow: { n: 80, color: "240,244,250", size: [1, 2.6], vx: [-8, 8], vy: [14, 32], wander: 8, flow: true, depth: true },
  bubbles: { n: 30, color: "140,240,230", size: [1.5, 4], vx: [-4, 4], vy: [-32, -12], ring: true, wander: 5, flow: true, depth: true }, // the same, rising (Gwen 18.12)
};
const PANIC_COUNT = 2.5, // × the preset's number of particles at the start of a session (tense body)
  CALM_COUNT = 0.3, // … once progress is full
  PANIC_SPEED = 2.6, // × the preset's speed when calm is 0
  CALM_SPEED = 0.4; // … when calm is 1
export const PARTICLE_STYLES = Object.keys(PRESETS);
// the prefilled games' places → their particles (Hollow Knight: glowing orbs; City of Tears would be rain)
export const WORLD_PARTICLES = { hks: "orbs", hk: "orbs", hkc: "rain", lis: "leaves", fw: "fireflies", mc: "rain", ow: "sparks", sn: "bubbles", sk: "snow", tld: "snow" };

const rnd = ([a, b]) => a + Math.random() * (b - a);

// rich look: soft shapes drawn once on a small canvas, then stamped (drawImage is cheap)
const sprites = new Map();
function sprite(key, paint, n = 64) {
  let c = sprites.get(key);
  if (!c) {
    c = document.createElement("canvas");
    c.width = c.height = n;
    paint(c.getContext("2d"), n / 2);
    sprites.set(key, c);
  }
  return c;
}
const radial = (ctx, R, col, stops) => {
  const gr = ctx.createRadialGradient(R, R, 0, R, R, R);
  for (const [o, a] of stops) gr.addColorStop(o, `rgba(${col},${a})`);
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, 2 * R, 2 * R);
};
// a glow: a bright core (a quarter of its radius) in a soft halo
const glowSprite = (col) =>
  sprite("glow" + col, (c, R) => radial(c, R, col, [[0, 1], [0.18, 0.9], [0.3, 0.3], [0.6, 0.07], [1, 0]]));
// a snowflake: dense in the middle, melting into the air at its edge
const flakeSprite = (col) =>
  sprite("flake" + col, (c, R) => radial(c, R, col, [[0, 1], [0.3, 0.85], [0.6, 0.32], [1, 0]]));
// a bubble: almost clear inside, a tinted rim, the light's reflection top left and a fainter one bottom right
const bubbleSprite = (col) =>
  sprite("bubble" + col, (c, R) => {
    const r = R - 1,
      body = c.createRadialGradient(R, R, 0, R, R, r);
    [[0, 0.02], [0.72, 0.07], [0.92, 0.5], [1, 0.12]].forEach(([o, a]) => body.addColorStop(o, `rgba(${col},${a})`));
    c.fillStyle = body;
    c.beginPath();
    c.arc(R, R, r, 0, 6.283);
    c.fill();
    const hx = R - 0.36 * r,
      hy = R - 0.4 * r,
      hl = c.createRadialGradient(hx, hy, 0, hx, hy, 0.3 * r);
    hl.addColorStop(0, "rgba(255,255,255,0.95)");
    hl.addColorStop(0.5, "rgba(255,255,255,0.4)");
    hl.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = hl;
    c.fillRect(0, 0, 2 * R, 2 * R);
    c.strokeStyle = "rgba(255,255,255,0.35)";
    c.lineWidth = 0.07 * r;
    c.lineCap = "round";
    c.beginPath();
    c.arc(R, R, 0.78 * r, 0.12 * Math.PI, 0.42 * Math.PI);
    c.stroke();
  });

// one particle layer on a canvas: the breathing screen's (Particles) or a preview's (picture screen)
export function createParticles() {
  let cv = null,
    g = null,
    P = null,
    parts = [],
    t = 0,
    origin = null; // () => { x, y, r } in canvas px: the circle the particles come out of (null: everywhere)

  // out of the circle's line (Gwen 17.12: the particles belong to the system, not a filter): born on the edge,
  // moving outwards (rain: falls from there), fading as they get far; anywhere = already on their way
  function emit(p, anywhere) {
    const o = origin(),
      th = Math.random() * 6.283,
      D = Math.max(cv.width, cv.height),
      falls = P.rain;
    p.x = o.x + Math.cos(th) * o.r;
    p.y = o.y + Math.sin(th) * o.r;
    if (falls) {
      p.vx = rnd(P.vx);
      p.vy = rnd(P.vy);
    } else {
      const mag = Math.max(14, Math.hypot((P.vx[0] + P.vx[1]) / 2, (P.vy[0] + P.vy[1]) / 2, P.wander || 0) * 1.4);
      p.vx = Math.cos(th) * mag * rnd([0.7, 1.3]) + rnd(P.vx) * 0.35;
      p.vy = Math.sin(th) * mag * rnd([0.7, 1.3]) + rnd(P.vy) * 0.35;
    }
    if (anywhere) {
      const k = Math.random() * (falls ? 0.5 : (0.45 * D) / Math.hypot(p.vx, p.vy));
      p.x += p.vx * k;
      p.y += p.vy * k;
    }
    p.ox = o.x;
    p.oy = o.y;
    p.or = o.r;
  }
  function spawn(p, anywhere) {
    const W = cv.width,
      H = cv.height,
      falls = P.vy[0] > 0;
    p.col = P.tones && layer.rich ? P.tones[(Math.random() * P.tones.length) | 0] : P.color;
    p.s = rnd(P.size);
    p.ph = Math.random() * 6.28;
    p.rot = Math.random() * 6.28;
    p.a = p.a ?? 0;
    p.kick = false;
    p.inside = false;
    // rain, snow, leaves (flow): from the top as usual, they slide around the circle (update), not out of it;
    // bubbles (flow, rising): the same from the bottom
    if (origin && !P.flow) return emit(p, anywhere);
    p.x = Math.random() * W;
    p.y = anywhere ? Math.random() * H : falls ? -10 : H + 10;
    p.vx = rnd(P.vx);
    p.vy = rnd(P.vy);
    p.s = rnd(P.size);
    p.ph = Math.random() * 6.28;
    p.rot = Math.random() * 6.28;
    p.a = p.a ?? 0;
    // depth (rich): z 0 = far (small, slow, faint) → 1 = near
    p.z = null;
    if (layer.rich && P.depth) {
      p.z = Math.random();
      p.s = P.size[0] + p.z * (P.size[1] - P.size[0]);
      p.vy *= 0.6 + 0.8 * p.z;
    }
  }
  const layer = {
    fade: 1.5, // s: how fast extra particles fade out (a demo can set it shorter)
    rich: false, // v2's look (see the top); set before start()
    bright: 1, // × the rich particles' opacity, past their usual caps (How it works' demo: read on the black)
    // keep: the same canvas and style already running -> they go on as they are (no new particles): the refuge
    // home and the breathing screen share them (Create your refuge with a picture)
    start(canvas, style, from = null, keep = false) {
      if (keep && cv === canvas && P && P === PRESETS[style] && parts.length) {
        origin = from;
        return;
      }
      cv = canvas;
      origin = from;
      P = PRESETS[style] || null;
      parts = [];
      t = 0;
      if (!cv) return;
      cv.width = cv.clientWidth; // particles are drawn in CSS px (cheaper; they are soft anyway)
      cv.height = cv.clientHeight;
      g = cv.getContext("2d");
      if (!P) return;
      for (let i = 0; i < Math.ceil(P.n * (P.panic || PANIC_COUNT)); i++) {
        const p = { a: i < P.n ? 1 : 0 }; // the usual number shows at once; the extra ones fade in
        spawn(p, true);
        parts.push(p);
      }
    },
    stop() {
      parts = [];
      P = null;
      if (g && cv) g.clearRect(0, 0, cv.width, cv.height);
    },
    // dt in s; calm 0 → 1 (current), stab 0 → 1 (progress, only rises), fill 0 → 1 (lungs, from the guide);
    // session: a breathing session, where a tense body shows many fast particles (the home stays quiet)
    // boost: more and brighter particles, same animation (the small demo of How it works)
    update(dt, calm, stab, fill, session = false, boost = 1) {
      if (!g || !cv) return;
      g.clearRect(0, 0, cv.width, cv.height);
      if (!P) return;
      t += dt;
      const W = cv.width,
        H = cv.height,
        // session: panic = PANIC_COUNT × the preset's number at PANIC_SPEED × its speed, down to CALM_COUNT /
        // CALM_SPEED as the body calms (speed follows calm now, number follows progress, which only rises)
        speed = session ? PANIC_SPEED + (CALM_SPEED - PANIC_SPEED) * calm : 1 - 0.55 * calm,
        count = Math.round(P.n * (session ? (P.panic || PANIC_COUNT) + (CALM_COUNT - (P.panic || PANIC_COUNT)) * stab : 1 - 0.65 * stab) * boost),
        lift = (0.5 - fill) * 14, // px: up on the inhale, down on the exhale
        glow = 0.55 + 0.45 * fill;
      const rich = this.rich;
      // rich: only the glows add light; flakes, leaves and bubbles lie over the picture
      g.globalCompositeOperation = P.rain || (rich && !P.glow) ? "source-over" : "lighter";
      const o = origin && P.flow ? origin() : null, // the circle rain, snow, leaves and bubbles slide around
        down = P.vy[0] > 0 ? 1 : -1; // falling or rising
      parts.forEach((p, i) => {
        p.a += ((i < count ? 1 : 0) - p.a) * Math.min(1, dt / this.fade); // extra particles fade out slowly
        const w = P.wander ? Math.sin(t * 0.7 + p.ph) * P.wander : 0;
        let vx = p.vx + w,
          vy = p.vy;
        p.x += vx * speed * dt;
        p.y += vy * speed * dt;
        if (o) {
          // the circle is a wall (Gwen 17.12): outside, a drop is kept just outside its line and slides along it;
          // through a gap between the arcs it may get in, then it is kept inside until it leaves by a gap
          const dx = p.x - o.x,
            dy = p.y - o.y,
            d = Math.hypot(dx, dy) || 1,
            nx = dx / d,
            ny = dy / d,
            phi = (Math.atan2(-dx, dy) + 2 * Math.PI) % (2 * Math.PI), // from 6 o'clock, clockwise (as the arcs)
            inGap = (o.gaps || []).some((g) => {
              const a = Math.abs(phi - g) % (2 * Math.PI);
              return Math.min(a, 2 * Math.PI - a) < o.half * 0.85;
            }),
            Ro = o.r * 1.05,
            Ri = o.r * 0.95;
          let wall = 0; // radius it is held at (0: free)
          if (!p.inside) {
            if (d < Ro) {
              if (inGap) p.inside = d < Ri;
              else wall = Ro;
            }
          } else if (d > Ri) {
            if (inGap) p.inside = !(d > Ro);
            else wall = Ri;
          }
          if (wall) {
            p.x = o.x + nx * wall;
            p.y = o.y + ny * wall;
            const vr = vx * nx + vy * ny; // the part going through the line is taken away: it slides
            if ((wall === Ro && vr < 0) || (wall === Ri && vr > 0)) {
              vx -= vr * nx;
              vy -= vr * ny;
            }
            // leaving the outer edge on the side: a little sideways push, so they don't all fall (rise) in two lines
            if (wall === Ro && ny * down > -0.3 && !p.kick) {
              p.kick = true;
              p.vx += nx * rnd([10, 70]);
            }
          }
        }
        p.dx = vx;
        p.dy = vy;
        p.rot += dt * 0.8 * speed;
        // leaving by a side: back on the other side, except the ones born on the circle (born again there,
        // never coming in from the screen's edges)
        const fromCircle = origin && !P.flow;
        if (p.x < -20) fromCircle ? spawn(p, false) : (p.x = W + 20);
        if (p.x > W + 20) fromCircle ? spawn(p, false) : (p.x = -20);
        if (p.y < -20 || p.y > H + 20) spawn(p, false);
        // out of the circle: fade with the distance from its edge, then born again on it
        let far = 1;
        if (origin && !P.flow) {
          const d = Math.hypot(p.x - p.ox, p.y - p.oy) - p.or,
            D = Math.max(W, H);
          far = d < 0 ? 0 : Math.min(1, d / 30) * (1 - Math.min(1, Math.max(0, (d - 0.25 * D) / (0.25 * D))));
          if (d > 0.5 * D || p.x < -20 || p.x > W + 20) {
            spawn(p, false);
            far = 0;
          }
        }
        if (p.a * far < 0.01) return;
        const A = Math.min(1, p.a * far * (boost > 1 ? 1.4 : 1));
        const y = P.rain ? p.y : p.y + lift,
          col = `rgba(${P.color},`;
        if (rich) return drawRich(p, y, A, speed, glow);
        if (P.rain) {
          // faster = longer, brighter, thicker streaks (a downpour in a crisis, a drizzle once calm)
          const k = Math.max(0.5, speed),
            len = 0.022 * (0.6 + 0.6 * k);
          g.strokeStyle = col + Math.min(0.5, 0.13 + 0.12 * k) * A + ")"; // fainter drops (Gwen 18.12: 2/3 of before)
          g.lineWidth = p.s * (0.7 + 0.35 * k);
          g.beginPath();
          g.moveTo(p.x - p.dx * len, y - p.dy * len); // its tail behind it: the head never crosses the circle
          g.lineTo(p.x, y);
          g.stroke();
        } else if (P.leaf) {
          g.fillStyle = col + 0.75 * A + ")";
          g.beginPath();
          g.ellipse(p.x, y, p.s, p.s * 0.45 * Math.abs(Math.cos(p.rot)) + 0.6, p.rot, 0, 6.28);
          g.fill();
        } else if (P.ring) {
          g.strokeStyle = col + 0.5 * A * glow + ")";
          g.lineWidth = 1;
          g.beginPath();
          g.arc(p.x, y, p.s, 0, 6.28);
          g.stroke();
        } else {
          const flick = P.glow ? 0.6 + 0.4 * Math.sin(t * 1.3 + p.ph * 3) : 1,
            a = A * glow * flick;
          if (P.glow) {
            g.fillStyle = col + 0.12 * a + ")";
            g.beginPath();
            g.arc(p.x, y, p.s * 4, 0, 6.28);
            g.fill();
          }
          g.fillStyle = col + 0.8 * a + ")";
          g.beginPath();
          g.arc(p.x, y, p.s, 0, 6.28);
          g.fill();
        }
      });
      g.globalCompositeOperation = "source-over";
      g.globalAlpha = 1;
    },
  };

  // the rich look of one particle at (p.x, y), opacity A
  function drawRich(p, y, A, speed, glow) {
    const B = layer.bright,
      fz = p.z == null ? 1 : 0.45 + 0.55 * p.z; // far ones fainter
    if (P.rain) {
      // more transparent than v1, the streak fading into its tail
      const k = Math.max(0.5, speed),
        len = 0.022 * (0.6 + 0.6 * k),
        tx = p.x - p.dx * len,
        ty = y - p.dy * len,
        a = Math.min(1, Math.min(0.3, 0.08 + 0.07 * k) * A * fz * B),
        gr = g.createLinearGradient(tx, ty, p.x, y);
      gr.addColorStop(0, `rgba(${P.color},0)`);
      gr.addColorStop(1, `rgba(${P.color},${a})`);
      g.strokeStyle = gr;
      g.lineWidth = p.s * (0.7 + 0.35 * k);
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(tx, ty);
      g.lineTo(p.x, y);
      g.stroke();
    } else if (P.leaf) {
      // a leaf turning over: pointed ends, a vein and a stem, its back a little darker
      const flip = Math.cos(p.rot * 1.6 + p.ph),
        sh = flip > 0 ? 1 : 0.78,
        [r, gg, b] = p.col.split(",").map(Number),
        s = p.s;
      g.save();
      g.translate(p.x, y);
      g.rotate(p.rot);
      g.scale(1, 0.12 + 0.88 * Math.abs(flip));
      g.globalAlpha = Math.min(1, 0.72 * A * B);
      g.fillStyle = `rgb(${(r * sh) | 0},${(gg * sh) | 0},${(b * sh) | 0})`;
      g.beginPath();
      g.moveTo(-s, 0);
      g.quadraticCurveTo(-0.1 * s, -0.62 * s, s, 0);
      g.quadraticCurveTo(-0.1 * s, 0.62 * s, -s, 0);
      g.fill();
      g.strokeStyle = `rgb(${(r * 0.55) | 0},${(gg * 0.5) | 0},${(b * 0.45) | 0})`;
      g.lineWidth = 0.7;
      g.globalAlpha = Math.min(1, 0.5 * A * B);
      g.beginPath();
      g.moveTo(-1.3 * s, 0);
      g.lineTo(0.85 * s, 0);
      g.stroke();
      g.restore();
    } else if (P.ring) {
      const rr = p.s * 1.5;
      g.globalAlpha = Math.min(1, (0.55 + 0.35 * glow) * A * fz * B);
      g.drawImage(bubbleSprite(P.color), p.x - rr, y - rr, 2 * rr, 2 * rr);
    } else if (!P.glow) {
      // snow: a soft flake, lighter than v1
      const rr = p.s * 1.8;
      g.globalAlpha = Math.min(1, 0.55 * (0.8 + 0.2 * glow) * A * fz * B);
      g.drawImage(flakeSprite(P.color), p.x - rr, y - rr, 2 * rr, 2 * rr);
    } else {
      // fireflies, orbs, embers: a soft glow (no hard halo edge), breathing slowly
      const flick = 0.6 + 0.4 * Math.sin(t * (P.ember ? 2.2 : 1.3) + p.ph * 3),
        a = Math.min(1, A * glow * flick * B),
        rr = p.s * 4;
      if (P.ember) {
        // an ember's short trail along its way, thin and fading out
        const tx = p.x - p.dx * 0.1,
          ty = y - p.dy * 0.1,
          tr = g.createLinearGradient(tx, ty, p.x, y);
        tr.addColorStop(0, `rgba(${p.col},0)`);
        tr.addColorStop(1, `rgba(${p.col},${0.25 * a})`);
        g.globalAlpha = 1;
        g.strokeStyle = tr;
        g.lineWidth = p.s * 0.45;
        g.lineCap = "round";
        g.beginPath();
        g.moveTo(tx, ty);
        g.lineTo(p.x, y);
        g.stroke();
      }
      g.globalAlpha = 0.85 * a;
      g.drawImage(glowSprite(p.col), p.x - rr, y - rr, 2 * rr, 2 * rr);
    }
    g.globalAlpha = 1;
  }
  return layer;
}
export const Particles = createParticles();
