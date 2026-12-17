/* The symptoms' small circles on the refuge home (Create your refuge): they drift slowly over the page like
 * fireflies (the "fireflies" particles, src/particles.js), around the big circle and never over it, over the
 * interface or over each other; their glow comes and goes (style.css). The obstacles are measured again on
 * every frame (the big circle grows and shrinks with the biodata): a circle turns before touching anything,
 * and one that still touches (an obstacle grew into it) is kept outside and bounces off slowly. A circle stops
 * under the pointer or the focus, so that it can be tapped. Each one keeps to its half of the page (data-zone
 * "top": above the big circle's centre, "bottom": under it), so that they stay balanced around it. Reduced
 * motion: no wander, they only move aside when something grows into them. */
const SPEED = 9; // px/s: the wander's pace
const MAX_V = 22; // px/s: never faster, even when pushed away
const GAP = 12; // px always kept free around a circle
const SOFT = 34; // px over which the pushing away builds up (they turn before touching anything)
const K = 3; // push strength (px/s² per px of closeness)
const BOUNCE = 6; // px/s: the slow speed a circle leaves a contact with

const still = matchMedia("(prefers-reduced-motion: reduce)");

// box: the layer they fly in; els: the circles (buttons); obstacles(): what they keep away from, in box px:
// { w, h, split, circles: [{ x, y, r }], rects: [{ l, t, r, b }] }; split: the y between the two halves
export function createFlight() {
  let box = null,
    els = [],
    flies = [],
    getObs = null,
    obs = null,
    raf = 0,
    last = 0,
    t = 0,
    ro = null;

  // a fly's half of the page: the y its centre stays between
  const zone = (f) => (f.zone === "top" ? [0, obs.split] : f.zone === "bottom" ? [obs.split, obs.h] : [0, obs.h]);
  // how close a circle at (x, y) of radius r comes to an obstacle, the edges or the other flies (px, < 0: overlap)
  function clearance(x, y, r, self) {
    let m = Math.min(x - r, y - r, obs.w - x - r, obs.h - y - r);
    for (const c of obs.circles) m = Math.min(m, Math.hypot(x - c.x, y - c.y) - c.r - r);
    for (const q of obs.rects) {
      const dx = Math.max(q.l - x, 0, x - q.r),
        dy = Math.max(q.t - y, 0, y - q.b);
      m = Math.min(m, Math.hypot(dx, dy) - r);
    }
    for (const f of flies) if (f !== self && f.placed) m = Math.min(m, Math.hypot(x - f.x, y - f.y) - f.r - r);
    return m;
  }
  // a free place for f, as far from everything as the space allows
  function place(f) {
    let best = null,
      bestC = -Infinity;
    const [lo, hi] = zone(f);
    for (let i = 0; i < 300; i++) {
      const x = f.r + Math.random() * Math.max(0, obs.w - 2 * f.r),
        y = Math.max(lo, f.r) + Math.random() * Math.max(0, Math.min(hi, obs.h - f.r) - Math.max(lo, f.r)),
        c = clearance(x, y, f.r, f);
      if (c > bestC) [best, bestC] = [{ x, y }, c];
      if (c > GAP + SOFT) break;
    }
    Object.assign(f, best, { placed: true });
  }
  function draw(f) {
    f.el.style.transform = `translate(${(f.x - f.r).toFixed(1)}px, ${(f.y - f.r).toFixed(1)}px)`;
  }
  // push away from a point (ox, oy) when closer than reach
  function push(f, ox, oy, reach, a) {
    const dx = f.x - ox,
      dy = f.y - oy,
      d = Math.hypot(dx, dy) || 0.01,
      pen = reach - d;
    if (pen <= 0) return;
    a.x += (K * pen * dx) / d;
    a.y += (K * pen * dy) / d;
  }

  // a contact: moved out by pen along the outward normal (nx, ny), then leaving it slowly (never towards it)
  function contact(f, nx, ny, pen) {
    f.x += nx * pen;
    f.y += ny * pen;
    if (still.matches) return;
    const vn = f.vx * nx + f.vy * ny;
    if (vn < BOUNCE) {
      f.vx += (BOUNCE - vn) * nx;
      f.vy += (BOUNCE - vn) * ny;
    }
  }
  // no overlap: each circle kept on the page, apart from the others and GAP away from the obstacles (these
  // last, so that the interface always stays clear)
  function separate() {
    for (const f of flies) {
      if (f.x < f.r) contact(f, 1, 0, f.r - f.x);
      if (f.x > obs.w - f.r) contact(f, -1, 0, f.x - obs.w + f.r);
      if (f.y < f.r) contact(f, 0, 1, f.r - f.y);
      if (f.y > obs.h - f.r) contact(f, 0, -1, f.y - obs.h + f.r);
    }
    for (let i = 0; i < flies.length; i++)
      for (let j = i + 1; j < flies.length; j++) {
        const f = flies[i],
          g = flies[j],
          dx = f.x - g.x,
          dy = f.y - g.y,
          d = Math.hypot(dx, dy) || 0.01,
          pen = f.r + g.r + GAP - d;
        if (pen <= 0) continue;
        contact(f, dx / d, dy / d, pen / 2);
        contact(g, -dx / d, -dy / d, pen / 2);
      }
    for (const f of flies) {
      for (const q of obs.rects) {
        const nx = Math.min(q.r, Math.max(q.l, f.x)),
          ny = Math.min(q.b, Math.max(q.t, f.y)),
          dx = f.x - nx,
          dy = f.y - ny,
          d = Math.hypot(dx, dy);
        if (d > 0) {
          if (d < f.r + GAP) contact(f, dx / d, dy / d, f.r + GAP - d);
        } else {
          // centre inside the rect: out by its nearest side
          const out = [
            [f.x - q.l, -1, 0],
            [q.r - f.x, 1, 0],
            [f.y - q.t, 0, -1],
            [q.b - f.y, 0, 1],
          ].sort((m, n) => m[0] - n[0])[0];
          contact(f, out[1], out[2], out[0] + f.r + GAP);
        }
      }
      for (const c of obs.circles) {
        const dx = f.x - c.x,
          dy = f.y - c.y,
          d = Math.hypot(dx, dy),
          pen = c.r + f.r + GAP - d;
        if (pen <= 0) continue;
        if (d < 0.01) contact(f, 0, f.zone === "bottom" ? 1 : -1, pen);
        else contact(f, dx / d, dy / d, pen);
      }
    }
  }

  function step(dt) {
    t += dt;
    for (const f of flies) {
      const a = { x: 0, y: 0 },
        room = f.r + GAP + SOFT;
      // edges
      if (f.x < room) a.x += K * (room - f.x);
      if (f.x > obs.w - room) a.x -= K * (f.x - obs.w + room);
      if (f.y < room) a.y += K * (room - f.y);
      if (f.y > obs.h - room) a.y -= K * (f.y - obs.h + room);
      // its half: the centre turns back before crossing the line between the halves
      const [lo, hi] = zone(f);
      if (lo > 0 && f.y < lo + SOFT) a.y += K * (lo + SOFT - f.y);
      if (hi < obs.h && f.y > hi - SOFT) a.y -= K * (f.y - hi + SOFT);
      for (const c of obs.circles) push(f, c.x, c.y, c.r + room, a);
      for (const q of obs.rects) {
        const nx = Math.min(q.r, Math.max(q.l, f.x)),
          ny = Math.min(q.b, Math.max(q.t, f.y));
        if (nx === f.x && ny === f.y) push(f, (q.l + q.r) / 2, (q.t + q.b) / 2, Infinity, a); // inside: straight out
        else push(f, nx, ny, room, a);
      }
      for (const g of flies) if (g !== f) push(f, g.x, g.y, f.r + g.r + GAP + SOFT / 2, a);
      if (still.matches) continue; // reduced motion: no wander (separate() still keeps them clear)
      if (f.hold) {
        f.vx *= Math.exp(-6 * dt); // stops softly under the finger
        f.vy *= Math.exp(-6 * dt);
      } else {
        // wander: a heading that turns slowly and irregularly
        const th = f.ph + 0.05 * t + 1.6 * Math.sin(t * 0.11 + f.p1) + 1.1 * Math.sin(t * 0.23 + f.p2),
          k = Math.min(1, dt * 0.8);
        f.vx += (SPEED * Math.cos(th) - f.vx) * k + a.x * dt;
        f.vy += (SPEED * Math.sin(th) - f.vy) * k + a.y * dt;
      }
      const v = Math.hypot(f.vx, f.vy);
      if (v > MAX_V) {
        f.vx *= MAX_V / v;
        f.vy *= MAX_V / v;
      }
      f.x += f.vx * dt;
      f.y += f.vy * dt;
    }
    separate();
  }
  function tick(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    obs = getObs(); // the big circle's size follows the biodata: measured again on every frame
    if (obs.w > 0) {
      step(dt);
      flies.forEach(draw);
    }
    raf = requestAnimationFrame(tick);
  }
  // the layout changed (resize, landscape): obstacles and sizes again, the circles kept inside
  function refresh() {
    if (!box) return;
    obs = getObs();
    for (const f of flies) {
      f.r = f.el.offsetWidth / 2;
      if (!f.placed) place(f);
      f.x = Math.min(Math.max(f.x, f.r), Math.max(f.r, obs.w - f.r));
      const [lo, hi] = zone(f);
      f.y = Math.min(Math.max(f.y, f.r, lo), Math.max(f.r, obs.h - f.r, lo), hi);
    }
    if (obs.w > 0) separate();
    flies.forEach(draw);
  }

  function stop() {
    cancelAnimationFrame(raf);
    raf = 0;
    ro?.disconnect();
    ro = null;
    box = null;
    flies = [];
  }
  return {
    stop,
    start(layer, circles, obstacles) {
      stop();
      if (!circles.length) return;
      box = layer;
      els = circles;
      getObs = obstacles;
      flies = els.map((el) => {
        const f = {
          el,
          x: 0,
          y: 0,
          vx: 0,
          vy: 0,
          r: 0,
          placed: false,
          hold: false,
          zone: el.dataset.zone,
          ph: Math.random() * 6.28,
          p1: Math.random() * 6.28,
          p2: Math.random() * 6.28,
        };
        const hold = (on) => () => (f.hold = on);
        el.addEventListener("pointerenter", hold(true));
        el.addEventListener("pointerdown", hold(true));
        el.addEventListener("pointerleave", hold(false));
        el.addEventListener("pointercancel", hold(false));
        el.addEventListener("focus", hold(true));
        el.addEventListener("blur", hold(false));
        el.style.setProperty("--glow-delay", (-Math.random() * 6).toFixed(2) + "s"); // glows out of step
        return f;
      });
      refresh();
      ro = new ResizeObserver(refresh);
      ro.observe(box);
      last = performance.now();
      raf = requestAnimationFrame(tick);
    },
  };
}
