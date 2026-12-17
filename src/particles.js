/* Particles over the refuge (breathing screen): a light layer in the mood of the place, not a game.
 * They follow the guide (rise a little on the inhale, sink on the exhale, glow with it), slow down as calm
 * comes (calm) and thin out with progress (stab). Off in the settings ("Particles"). Style "auto" picks
 * the game's preset (WORLD_PARTICLES), fireflies for any other video or picture. */
const PRESETS = {
  fireflies: { n: 36, color: "255,232,160", size: [1.4, 2.8], vx: [-7, 7], vy: [-7, 7], glow: true, wander: 9 },
  orbs: { n: 28, color: "190,225,255", size: [2, 4.5], vx: [-4, 4], vy: [-12, -4], glow: true, wander: 5 },
  rain: { n: 140, color: "200,212,235", size: [0.8, 1.3], vx: [-40, -25], vy: [520, 720], rain: true },
  leaves: { n: 16, color: "214,140,70", size: [4, 7], vx: [18, 40], vy: [20, 38], leaf: true, wander: 14 },
  sparks: { n: 40, color: "255,160,70", size: [1, 2.2], vx: [-8, 8], vy: [-45, -20], glow: true, wander: 14 },
  snow: { n: 80, color: "240,244,250", size: [1, 2.6], vx: [-8, 8], vy: [14, 32], wander: 8 },
  bubbles: { n: 30, color: "140,240,230", size: [1.5, 4], vx: [-4, 4], vy: [-32, -12], ring: true, wander: 5 },
};
export const PARTICLE_STYLES = Object.keys(PRESETS);
// the prefilled games' places → their particles (Hollow Knight: glowing orbs; City of Tears would be rain)
export const WORLD_PARTICLES = { hks: "orbs", hk: "orbs", hkc: "rain", lis: "leaves", fw: "fireflies", mc: "rain", ow: "sparks", sn: "bubbles", sk: "snow", tld: "snow" };

const rnd = ([a, b]) => a + Math.random() * (b - a);

// one particle layer on a canvas: the breathing screen's (Particles) or a preview's (picture screen)
export function createParticles() {
  let cv = null,
    g = null,
    P = null,
    parts = [],
    t = 0;

  function spawn(p, anywhere) {
    const W = cv.width,
      H = cv.height,
      falls = P.vy[0] > 0;
    p.x = Math.random() * W;
    p.y = anywhere ? Math.random() * H : falls ? -10 : H + 10;
    p.vx = rnd(P.vx);
    p.vy = rnd(P.vy);
    p.s = rnd(P.size);
    p.ph = Math.random() * 6.28;
    p.rot = Math.random() * 6.28;
    p.a = p.a ?? 0;
  }
  return {
    start(canvas, style) {
      cv = canvas;
      P = PRESETS[style] || null;
      parts = [];
      t = 0;
      if (!cv) return;
      cv.width = cv.clientWidth; // particles are drawn in CSS px (cheaper; they are soft anyway)
      cv.height = cv.clientHeight;
      g = cv.getContext("2d");
      if (!P) return;
      for (let i = 0; i < P.n; i++) {
        const p = { a: 0 };
        spawn(p, true);
        parts.push(p);
      }
    },
    stop() {
      parts = [];
      P = null;
      if (g && cv) g.clearRect(0, 0, cv.width, cv.height);
    },
    // dt in s; calm 0 → 1 (current), stab 0 → 1 (progress, only rises), fill 0 → 1 (lungs, from the guide)
    update(dt, calm, stab, fill) {
      if (!g || !cv) return;
      g.clearRect(0, 0, cv.width, cv.height);
      if (!P) return;
      t += dt;
      const W = cv.width,
        H = cv.height,
        speed = 1 - 0.55 * calm, // slower as calm comes
        count = Math.round(P.n * (1 - 0.65 * stab)), // fewer as progress grows
        lift = (0.5 - fill) * 14, // px: up on the inhale, down on the exhale
        glow = 0.55 + 0.45 * fill;
      g.globalCompositeOperation = P.rain ? "source-over" : "lighter";
      parts.forEach((p, i) => {
        p.a += ((i < count ? 1 : 0) - p.a) * Math.min(1, dt / 1.5); // extra particles fade out slowly
        const w = P.wander ? Math.sin(t * 0.7 + p.ph) * P.wander : 0;
        p.x += (p.vx + w) * speed * dt;
        p.y += p.vy * speed * dt;
        p.rot += dt * 0.8 * speed;
        if (p.x < -20) p.x = W + 20;
        if (p.x > W + 20) p.x = -20;
        if (p.y < -20 || p.y > H + 20) spawn(p, false);
        if (p.a < 0.01) return;
        const y = P.rain ? p.y : p.y + lift,
          col = `rgba(${P.color},`;
        if (P.rain) {
          g.strokeStyle = col + 0.35 * p.a + ")";
          g.lineWidth = p.s;
          g.beginPath();
          g.moveTo(p.x, y);
          g.lineTo(p.x + p.vx * 0.03, y + p.vy * 0.03);
          g.stroke();
        } else if (P.leaf) {
          g.fillStyle = col + 0.75 * p.a + ")";
          g.beginPath();
          g.ellipse(p.x, y, p.s, p.s * 0.45 * Math.abs(Math.cos(p.rot)) + 0.6, p.rot, 0, 6.28);
          g.fill();
        } else if (P.ring) {
          g.strokeStyle = col + 0.5 * p.a * glow + ")";
          g.lineWidth = 1;
          g.beginPath();
          g.arc(p.x, y, p.s, 0, 6.28);
          g.stroke();
        } else {
          const flick = P.glow ? 0.6 + 0.4 * Math.sin(t * 1.3 + p.ph * 3) : 1,
            a = p.a * glow * flick;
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
    },
  };
}
export const Particles = createParticles();
