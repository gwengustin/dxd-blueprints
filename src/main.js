import './style.css';
import { Ambience } from './ambience.js';

/* Breather – prototype visuel
 * - Choix du refuge (Hollow Knight, ou une vidéo YouTube cadrée par l'utilisateur)
 * - Écran Breather : bille sur un demi-cercle fin, inspiration (monte, ralentit en haut)
 *   puis expiration (redescend lentement)
 * - Plus la crise se stabilise, plus le refuge apparaît, la musique monte
 *   et le guide de respiration s'efface.
 */
const $ = (id) => document.getElementById(id);
const store = {
  get(k, d) { try { const v = localStorage.getItem('breather.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { localStorage.setItem('breather.' + k, JSON.stringify(v)); },
};

/* ---------- Refuges ---------- */
const WORLDS = [
  { id: 'hk', name: 'Hollow Knight', hint: 'Le chevalier au repos sur le banc', kind: 'youtube', fixed: true,
    url: 'https://www.youtube.com/watch?v=4BcsB4OTXP0', start: 60, end: 840, // passage 1:00 → 14:00 en boucle
    focus: { x: 0.705, y: 0.55 }, zoom: 1.6, sound: 'ambience' }, // son généré à la place de celui de la vidéo
  { id: 'yt', name: 'Vidéo YouTube', hint: 'Colle un lien, puis cadre ce qui sera au centre du cercle', kind: 'youtube',
    focus: { x: 0.5, y: 0.5 }, zoom: 1.1 },
];
if (!WORLDS.some((w) => w.id === store.get('world'))) store.set('world', 'hk');
let worldId = store.get('world', 'hk');
let localVideoUrl = null;

// « 1:30 », « 90 » ou « 1:02:03 » → secondes
function parseTime(str) {
  if (!str || !str.trim()) return null;
  const parts = str.trim().split(':').map(Number);
  if (parts.some(isNaN)) return null;
  return parts.reduce((a, x) => a * 60 + x, 0);
}
const fmtTime = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

/* Position de la vidéo 16:9 dans un cadre W×H pour que le point « focus » tombe en (cx, cy) */
function frameRect(W, H, cx, cy, f) {
  const vh = H * f.z, vw = Math.max(vh * 16 / 9, W);
  return { width: vw, height: vh,
    left: Math.min(0, Math.max(W - vw, cx - f.x * vw)), top: Math.min(0, Math.max(H - vh, cy - f.y * vh)) };
}
const px = (r) => ({ width: r.width + 'px', height: r.height + 'px', left: r.left + 'px', top: r.top + 'px' });

/* Aperçu du cadrage (vidéo YouTube personnalisée) */
let preview = null, previewTimer = null;
function layoutPreview() {
  const box = document.querySelector('.preview'); if (!box) return;
  const ph = $('phone'); box.style.aspectRatio = ph.clientWidth + ' / ' + ph.clientHeight; // même format que l'écran
  const ifr = box.querySelector('iframe'); if (!ifr) return;
  const W = box.clientWidth, H = box.clientHeight;
  Object.assign(ifr.style, px(frameRect(W, H, W / 2, H / 2, framing(WORLDS[1]))));
}
async function loadPreview(url) {
  const info = parseYouTube(url);
  const sg = store.get('seg.' + WORLDS[1].id, {});
  if (info && sg.start != null) info.start = sg.start;
  const box = document.querySelector('.preview');
  if (!box) return;
  if (preview) { try { preview.destroy(); } catch {} preview = null; }
  box.querySelector('.pv').innerHTML = '<div id="yt-preview"></div>';
  box.classList.toggle('empty', !info);
  if (!info) return;
  await loadYtApi();
  preview = new YT.Player('yt-preview', {
    videoId: info.id,
    playerVars: { autoplay: 1, mute: 1, controls: 0, disablekb: 1, modestbranding: 1, rel: 0, playsinline: 1,
      loop: 1, playlist: info.id, start: info.start, iv_load_policy: 3, fs: 0 },
    events: { onReady: (e) => { e.target.mute(); e.target.playVideo(); layoutPreview(); } },
  });
}

function renderWorlds() {
  const box = $('worlds');
  box.innerHTML = '';
  if (preview) { try { preview.destroy(); } catch {} preview = null; }
  for (const w of WORLDS) {
    const el = document.createElement('div');
    el.className = 'world' + (w.id === worldId ? ' selected' : '');
    el.innerHTML = `<div class="name">${w.name}</div><div class="hint">${w.hint}</div>`;
    if (w.kind === 'youtube' && !w.fixed) {
      const ed = document.createElement('div');
      ed.className = 'editor';
      const f = framing(w);
      ed.innerHTML = `
        <input class="url" placeholder="https://www.youtube.com/watch?v=…">
        <div class="seg">
          <label>Début <input class="t" data-k="start" placeholder="0:00"></label>
          <label>Fin <input class="t" data-k="end" placeholder="fin"></label>
          <span class="hint">en boucle</span>
        </div>
        <div class="frame-edit">
          <div class="preview empty"><div class="pv"></div>
            <svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40"/></svg>
            <span class="pv-empty">aperçu</span></div>
          <div class="sliders">
            <label>Horizontal<input type="range" data-k="x" min="0" max="1" step="0.005" value="${f.x}"></label>
            <label>Vertical<input type="range" data-k="y" min="0" max="1" step="0.005" value="${f.y}"></label>
            <label>Zoom<input type="range" data-k="z" min="1" max="3" step="0.05" value="${f.z}"></label>
            <span class="hint">Place ce qui doit être au centre du cercle.</span>
          </div>
        </div>`;
      ed.addEventListener('click', (e) => e.stopPropagation());
      const inp = ed.querySelector('.url');
      inp.value = store.get('yt.' + w.id, '');
      inp.addEventListener('input', () => {
        store.set('yt.' + w.id, inp.value.trim());
        clearTimeout(previewTimer); previewTimer = setTimeout(() => loadPreview(inp.value.trim()), 600);
      });
      const seg = store.get('seg.' + w.id, {});
      ed.querySelectorAll('input.t').forEach((t) => {
        t.value = seg[t.dataset.k] != null ? fmtTime(seg[t.dataset.k]) : '';
        t.addEventListener('change', () => {
          const cur = store.get('seg.' + w.id, {});
          const v = parseTime(t.value);
          if (v == null) delete cur[t.dataset.k]; else cur[t.dataset.k] = v;
          t.value = v == null ? '' : fmtTime(v);
          store.set('seg.' + w.id, cur);
          clearTimeout(previewTimer); previewTimer = setTimeout(() => loadPreview(inp.value.trim()), 300);
        });
      });
      ed.querySelectorAll('input[type=range]').forEach((r) => r.addEventListener('input', () => {
        const cur = framing(w); cur[r.dataset.k] = +r.value;
        store.set('frame.' + w.id, { x: cur.x, y: cur.y, z: cur.z });
        layoutPreview();
      }));
      el.appendChild(ed);
      requestAnimationFrame(layoutPreview);
      if (w.id === worldId) setTimeout(() => loadPreview(inp.value.trim()), 0);
    }
    el.addEventListener('click', () => { if (worldId !== w.id) { worldId = w.id; store.set('world', w.id); renderWorlds(); } });
    box.appendChild(el);
  }
}

let show = function (screen) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
  $(screen).classList.add('active');
}

/* ---------- YouTube ---------- */
function parseYouTube(s) {
  if (!s) return null;
  if (/^[\w-]{11}$/.test(s)) return { id: s, start: 0 };
  try {
    const u = new URL(s);
    let id = u.searchParams.get('v');
    if (!id && u.hostname.includes('youtu.be')) id = u.pathname.slice(1);
    if (!id) { const m = u.pathname.match(/\/(embed|shorts|live)\/([\w-]{11})/); if (m) id = m[2]; }
    const t = u.searchParams.get('t') || u.searchParams.get('start') || '0';
    return id ? { id, start: parseInt(t, 10) || 0 } : null;
  } catch { return null; }
}
let ytPlayer = null, ytReady = false, ytApiLoaded = null, ytSeg = null;
function loadYtApi() {
  if (ytApiLoaded) return ytApiLoaded;
  ytApiLoaded = new Promise((res) => {
    window.onYouTubeIframeAPIReady = res;
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    document.head.appendChild(s);
  });
  return ytApiLoaded;
}
async function prepareYouTube(info) {
  await loadYtApi();
  if (ytPlayer) { ytPlayer.destroy(); ytPlayer = null; ytReady = false; $('yt-wrap').innerHTML = '<div id="yt"></div>'; }
  ytSeg = info;
  ytPlayer = new YT.Player('yt', {
    videoId: info.id,
    playerVars: { autoplay: 0, controls: 0, disablekb: 1, modestbranding: 1, rel: 0, playsinline: 1,
      loop: info.end ? 0 : 1, playlist: info.id, start: info.start, iv_load_policy: 3, fs: 0 },
    events: {
      onReady: () => { ytReady = true; ytPlayer.setVolume(0); layoutWorld(); },
      onStateChange: (e) => { if (e.data === YT.PlayerState.ENDED) { ytPlayer.seekTo(ytSeg.start || 0, true); ytPlayer.playVideo(); } },
    },
  });
}

/* Recadre la vidéo 16:9 pour que le point « focus » (le personnage) tombe au centre du demi-cercle */
function circleCenter() {
  const ph = $('phone').getBoundingClientRect(), g = $('guide').getBoundingClientRect();
  const k = g.width / 300; // viewBox 300 x 300
  return { x: g.left - ph.left + ARC.cx * k, y: g.top - ph.top + ARC.cy * k };
}
function framing(w) {
  const d = { x: (w.focus || {}).x ?? 0.5, y: (w.focus || {}).y ?? 0.5, z: w.zoom || 1.1 };
  return Object.assign(d, store.get('frame.' + w.id, {}));
}
function layoutWorld() {
  const w = currentWorld(), ph = $('phone').getBoundingClientRect(), c = circleCenter();
  const W = ph.width, H = ph.height;
  const f = framing(w);
  const ifr = document.querySelector('#yt-wrap iframe');
  if (ifr) Object.assign(ifr.style, px(frameRect(W, H, c.x, c.y, f)));
  // personnage de remplacement : seulement quand le refuge n'a pas déjà le sien
  const own = w.kind === 'youtube';
  for (const id of ['character', 'character-img']) {
    const el = $(id);
    el.style.visibility = own ? 'hidden' : 'visible';
    if (own) el.style.display = 'none';
    el.style.left = c.x + 'px'; el.style.top = c.y + 'px';
  }
}
window.addEventListener('resize', () => { if (running) layoutWorld(); });

/* ---------- Grotte générée + son doux (hors-ligne) ---------- */
const cave = { ctx: null, parts: [], audio: null, gain: null };
function initCave() {
  const c = $('cave');
  c.width = c.clientWidth * devicePixelRatio; c.height = c.clientHeight * devicePixelRatio;
  cave.ctx = c.getContext('2d');
  cave.parts = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(),
    r: 0.5 + Math.random() * 2, v: 0.004 + Math.random() * 0.012, p: Math.random() * 6.28 }));
}
function drawCave(t) {
  const c = $('cave'), g = cave.ctx; if (!g) return;
  const w = c.width, h = c.height;
  const bg = g.createRadialGradient(w / 2, h * 0.48, 10, w / 2, h * 0.5, h * 0.75);
  bg.addColorStop(0, '#1b2b3f'); bg.addColorStop(0.5, '#0b1320'); bg.addColorStop(1, '#020306');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  // silhouettes de stalactites / sol
  g.fillStyle = '#010204';
  g.beginPath(); g.moveTo(0, 0);
  for (let i = 0; i <= 12; i++) g.lineTo((i / 12) * w, (i % 2 ? 0.12 : 0.05) * h + Math.sin(i * 1.7) * 0.03 * h);
  g.lineTo(w, 0); g.fill();
  g.beginPath(); g.moveTo(0, h);
  for (let i = 0; i <= 10; i++) g.lineTo((i / 10) * w, h * (0.86 + Math.sin(i * 2.3) * 0.03));
  g.lineTo(w, h); g.fill();
  // lucioles qui montent lentement
  for (const p of cave.parts) {
    p.y -= p.v / 60; if (p.y < -0.02) { p.y = 1.02; p.x = Math.random(); }
    const a = 0.35 + 0.35 * Math.sin(t / 900 + p.p);
    g.fillStyle = `rgba(180,220,255,${a})`;
    g.beginPath(); g.arc((p.x + Math.sin(t / 3000 + p.p) * 0.01) * w, p.y * h, p.r * devicePixelRatio, 0, 6.28); g.fill();
  }
}
function startCaveAudio() {
  const A = new (window.AudioContext || window.webkitAudioContext)();
  const gain = A.createGain(); gain.gain.value = 0;
  const lp = A.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
  lp.connect(gain); gain.connect(A.destination);
  [110, 164.8, 220, 277.2].forEach((f, i) => { // accord doux (La majeur ouvert)
    const o = A.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    const og = A.createGain(); og.gain.value = 0.12 / (i + 1);
    const lfo = A.createOscillator(); lfo.frequency.value = 0.05 + i * 0.03;
    const lg = A.createGain(); lg.gain.value = 0.04 / (i + 1);
    lfo.connect(lg); lg.connect(og.gain); o.connect(og); og.connect(lp); o.start(); lfo.start();
  });
  cave.audio = A; cave.gain = gain;
}

/* ---------- Respiration ---------- */
let inspS = store.get('insp', 4), expS = store.get('exp', 6);
const ARC = { cx: 150, cy: 150, r: 115 };
const GAP = 0.2; // demi-coupure en radians (~11°), doit correspondre aux arcs de index.html
function breathAt(ms) {
  const cyc = (inspS + expS) * 1000, t = ms % cyc;
  if (t < inspS * 1000) {
    const u = t / (inspS * 1000);
    return { phase: 'in', u, s: 0.5 * (1 - Math.cos(u * Math.PI)) / 2 }; // bas → gauche → haut, ralentit en haut
  }
  const u = (t - inspS * 1000) / (expS * 1000);
  return { phase: 'out', u, s: 0.5 + 0.5 * (1 - Math.cos(u * Math.PI)) / 2 }; // haut → droite → bas, plus long
}

/* ---------- Son du souffle (bruit filtré, synchronisé avec la bille) ---------- */
const breathSnd = { ctx: null, gain: null, filter: null, vol: store.get('breathVol', 0.6) };
function startBreathSound() {
  if (breathSnd.ctx) { breathSnd.ctx.resume(); return; }
  const A = new (window.AudioContext || window.webkitAudioContext)();
  const len = A.sampleRate * 2, buf = A.createBuffer(1, len, A.sampleRate), d = buf.getChannelData(0);
  let b = 0; // bruit « rose-brun » : plus doux qu'un bruit blanc
  for (let i = 0; i < len; i++) { b = 0.97 * b + 0.03 * (Math.random() * 2 - 1); d[i] = b * 6; }
  const src = A.createBufferSource(); src.buffer = buf; src.loop = true;
  const filter = A.createBiquadFilter(); filter.type = 'bandpass'; filter.Q.value = 0.8; filter.frequency.value = 500;
  const gain = A.createGain(); gain.gain.value = 0;
  src.connect(filter); filter.connect(gain); gain.connect(A.destination); src.start();
  Object.assign(breathSnd, { ctx: A, gain, filter });
}
function updateBreathSound(b, fade) {
  if (!breathSnd.ctx) return;
  const env = Math.pow(Math.max(0, Math.sin(Math.PI * b.u)), 0.7); // monte puis retombe à chaque phase
  // inspiration : plus clair et montant ; expiration : plus grave et descendant
  const f = b.phase === 'in' ? 450 + 900 * b.u : 1100 - 750 * b.u;
  const t = breathSnd.ctx.currentTime;
  breathSnd.filter.frequency.setTargetAtTime(f, t, 0.05);
  breathSnd.gain.gain.setTargetAtTime(0.5 * env * fade * breathSnd.vol, t, 0.05);
}
function stopBreathSound() { if (breathSnd.ctx) { breathSnd.gain.gain.value = 0; breathSnd.ctx.suspend(); } }

/* ---------- Biodonnées → stabilisation ---------- */
let src = 'simdata', stab = 0, target = 0, sessionStart = 0, ws = null, last = {}, validFor = 0;
function connectSimData() {
  if (ws) { ws.close(); ws = null; }
  try { ws = new WebSocket($('ws-url').value.trim()); } catch { return; }
  ws.onmessage = (e) => {
    try {
      const d = JSON.parse(e.data);
      lastMsg = performance.now();
      last = {
        calm: d.states?.calm_index, coh: d.biometrics?.hrv?.coherence, bpm: d.biometrics?.hrv?.bpm,
        artifact: d.states?.artifact_flag, state: d.states?.state_name, resp: d.biometrics?.respiration?.phase,
      };
    } catch {}
  };
  ws.onclose = () => { last.closed = true; setTimeout(() => { if (src === 'simdata' && running) connectSimData(); }, 3000); };
  ws.onopen = () => { last = {}; };
}
let lastMsg = 0;
const simdataLive = () => ws && !last.closed && last.calm !== undefined && performance.now() - lastMsg < 2000;
function updateTarget(dt) {
  const st = $('status');
  if (src === 'simdata') {
    st.className = simdataLive() ? 'on' : 'ko';
    st.innerHTML = '<span class="dot"></span>' + (simdataLive() ? 'SimData' : 'SimData absent : simulation');
  } else { st.className = ''; st.innerHTML = '<span class="dot"></span>' + (src === 'auto' ? 'simulation' : 'manuel'); }
  if (src === 'auto' || (src === 'simdata' && !simdataLive())) {
    const m = (performance.now() - sessionStart) / 1000;
    target = Math.min(1, Math.max(0, (m - 8) / 110)); // 8 s de crise puis ~2 min pour se poser
  } else if (src === 'manual') {
    target = parseFloat($('stab-slider').value);
  } else if (src === 'simdata') {
    // donnée « validée » : pas d'artefact, et l'état doit tenir quelques secondes
    if (last.artifact) { validFor = 0; return; }
    validFor += dt;
    const raw = 0.6 * norm(last.calm) + 0.4 * norm(last.coh);
    if (validFor > 3) target = raw;
  }
}
const norm = (v) => (v === undefined || v === null ? 0 : v > 1.5 ? Math.min(1, v / 100) : Math.max(0, Math.min(1, v)));
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/* ---------- Boucle ---------- */
let running = false, t0 = 0, lastFrame = 0;
function frame(now) {
  if (!running) return;
  try { step(now); } catch (e) { console.error(e); }
  requestAnimationFrame(frame);
}
function step(now) {
  // au premier rendu, l'horodatage de requestAnimationFrame peut précéder le clic : on borne les durées à 0
  const dt = Math.max(0, Math.min(0.1, (now - lastFrame) / 1000)); lastFrame = now;
  updateTarget(dt);
  // monte lentement, redescend un peu plus vite (pas de faux « tout va bien »)
  const rate = target > stab ? 0.02 : 0.05;
  stab += Math.max(-rate * dt * 10, Math.min(rate * dt * 10, (target - stab))) * 0.5;
  if (src === 'manual') stab = target;

  const b = breathAt(Math.max(0, now - t0));
  // cercle complet : part du milieu en bas, monte par la gauche (inspiration),
  // redescend par la droite (expiration, plus longue)
  const phi = 2 * Math.PI * b.s;
  const x = ARC.cx - ARC.r * Math.sin(phi), y = ARC.cy + ARC.r * Math.cos(phi);
  const ball = $('ball');
  ball.setAttribute('cx', x.toFixed(2)); ball.setAttribute('cy', y.toFixed(2));
  // la ligne est coupée en haut et en bas : la bille s'efface en traversant ces coupures
  const toCut = Math.min(phi % Math.PI, Math.PI - (phi % Math.PI));
  ball.style.opacity = smooth(0.02, GAP * 1.8, toCut);

  const world = smooth(0.1, 0.85, stab);
  const guideFade = 1 - 0.85 * smooth(0.35, 1, stab);
  $('world-layer').style.opacity = world;
  $('character').style.opacity = $('character-img').style.opacity = world; // rien quand l'écran est noir
  $('guide').style.opacity = guideFade;
  $('cue').style.opacity = guideFade * (1 - smooth(0.5, 0.9, stab));
  $('cue').textContent = b.phase === 'in' ? 'Inspire' : 'Expire';
  updateBreathSound(b, guideFade);

  const vol = Math.round(100 * smooth(0.05, 0.9, stab));
  if (currentWorld().sound === 'ambience') Ambience.set(vol / 100, stab);
  if (ytPlayer && ytReady) {
    ytPlayer.setVolume(currentWorld().sound === 'ambience' ? 0 : vol);
    if (ytSeg && ytSeg.end && ytPlayer.getCurrentTime() >= ytSeg.end) ytPlayer.seekTo(ytSeg.start, true);
  }
  const lv = $('local-video'); if (lv.style.display === 'block') lv.volume = vol / 100;
  if (cave.gain) cave.gain.gain.setTargetAtTime(0.6 * vol / 100, cave.audio.currentTime, 0.5);
  if (worldId === 'cave') drawCave(now);

  if ($('debug').classList.contains('show')) {
    $('readout').textContent =
      `stabilisation ${stab.toFixed(2)} (cible ${target.toFixed(2)})\nunivers ${(world * 100) | 0}%  musique ${vol}%  guide ${(guideFade * 100) | 0}%` +
      (src === 'simdata' ? `\nSimData: ${last.closed ? 'déconnecté' : last.calm === undefined ? 'en attente…' : `calm ${(+last.calm).toFixed(2)} cohérence ${(+last.coh).toFixed(2)} ${Math.round(last.bpm)} bpm ${last.state || ''}${last.artifact ? ' ARTEFACT' : ''}`}` : '');
  }
}

/* ---------- Navigation ---------- */
function currentWorld() { return WORLDS.find((w) => w.id === worldId); }
$('to-home').addEventListener('click', () => {
  const w = currentWorld();
  $('home-world').textContent = 'Refuge : ' + w.name;
  if (w.kind === 'youtube') {
    const raw = store.get('yt.' + w.id, w.url || '');
    const info = parseYouTube(raw);
    if (!info) { alertField(); return; }
    // segment choisi (1:00 → 14:00) seulement pour la vidéo par défaut
    if (w.url && raw === w.url) { info.start = w.start; info.end = w.end; }
    if (!w.fixed) { const sg = store.get('seg.' + w.id, {}); if (sg.start != null) info.start = sg.start; if (sg.end != null) info.end = sg.end; }
    prepareYouTube(info);
  }
  if (w.kind === 'file' && !localVideoUrl) { alertField(); return; }
  if (preview) { try { preview.destroy(); } catch {} preview = null; }
  show('screen-home');
});
function alertField() {
  const el = document.querySelector('.world.selected .hint');
  if (el) { el.style.color = '#f88'; setTimeout(() => (el.style.color = ''), 1500); }
}
$('change-world').addEventListener('click', () => { show('screen-choose'); renderWorlds(); });
$('breather-btn').addEventListener('click', () => {
  const w = currentWorld();
  $('yt-wrap').style.display = w.kind === 'youtube' ? 'block' : 'none';
  $('local-video').style.display = w.kind === 'file' ? 'block' : 'none';
  $('cave').style.display = w.kind === 'generated' ? 'block' : 'none';
  show('screen-breathe');
  layoutWorld();
  if (w.kind === 'youtube' && ytPlayer && ytReady) { ytPlayer.setVolume(0); if (ytSeg.start) ytPlayer.seekTo(ytSeg.start, true); ytPlayer.playVideo(); }
  if (w.kind === 'file') { const v = $('local-video'); v.src = localVideoUrl; v.volume = 0; v.play(); }
  if (w.kind === 'generated') { initCave(); if (!cave.audio) startCaveAudio(); else cave.audio.resume(); }
  stab = 0; target = 0; validFor = 0; sessionStart = t0 = lastFrame = performance.now();
  if (src === 'simdata' && (!ws || last.closed)) connectSimData();
  startBreathSound();
  if (w.sound === 'ambience') { Ambience.start(); Ambience.set(0, 0); }
  running = true; requestAnimationFrame(frame);
});
$('stop-btn').addEventListener('click', () => {
  running = false;
  if (ytPlayer && ytReady) ytPlayer.pauseVideo();
  $('local-video').pause();
  if (cave.audio) cave.audio.suspend();
  stopBreathSound();
  Ambience.stop();
  show('screen-home');
});

/* ---------- Réglages ---------- */
const toggleDebug = () => $('debug').classList.toggle('show');
$('gear').addEventListener('click', toggleDebug);
document.addEventListener('keydown', (e) => { if (e.key === 'd' && e.target.tagName !== 'INPUT') toggleDebug(); });
document.querySelectorAll('input[name=src]').forEach((r) => r.addEventListener('change', () => {
  src = r.value;
  if (src === 'simdata') connectSimData(); else if (ws) { ws.close(); ws = null; }
  if (src === 'auto') sessionStart = performance.now() - stab * 110000 - 8000;
}));
// même machine que la page : marche aussi depuis le téléphone (http://IP-du-PC:5180)
$('ws-url').value = store.get('ws', `ws://${location.hostname || 'localhost'}:8081`);
$('ws-url').addEventListener('change', () => { store.set('ws', $('ws-url').value); if (src === 'simdata') connectSimData(); });
const bindBreath = (id, set) => {
  const i = $(id), v = $(id + '-v');
  i.value = id === 'insp' ? inspS : expS; v.textContent = i.value + ' s';
  i.addEventListener('input', () => { set(parseFloat(i.value)); v.textContent = i.value + ' s'; store.set(id, parseFloat(i.value)); });
};
bindBreath('insp', (x) => (inspS = x));
bindBreath('exp', (x) => (expS = x));

// cadrage réglable (enregistré par refuge)
function syncFrameSliders() {
  const f = framing(currentWorld());
  $('fx').value = f.x; $('fy').value = f.y; $('fz').value = f.z;
}
for (const id of ['fx', 'fy', 'fz']) $(id).addEventListener('input', () => {
  store.set('frame.' + worldId, { x: +$('fx').value, y: +$('fy').value, z: +$('fz').value });
  layoutWorld();
});
$('frame-reset').addEventListener('click', () => { localStorage.removeItem('breather.frame.' + worldId); syncFrameSliders(); layoutWorld(); });
$('gear').addEventListener('click', syncFrameSliders);

// vérifie au lancement (et à chaque retour à l'accueil) que SimData envoie bien des données
function checkSimData() {
  const el = $('sim-check');
  if (src !== 'simdata') { el.textContent = ''; return; }
  el.className = 'sub'; el.textContent = 'Recherche de SimData…';
  if (!ws || last.closed) connectSimData();
  setTimeout(() => {
    if (simdataLive()) { el.className = 'sub ok'; el.textContent = '● SimData connecté'; }
    else {
      el.className = 'sub ko';
      el.innerHTML = 'SimData n\'est pas lancé (' + $('ws-url').value + ').<br>Lance-le, ou le Breather utilisera la simulation.<br><button class="link" id="sim-retry">Réessayer</button>';
      $('sim-retry').onclick = checkSimData;
    }
  }, 1500);
}
const _show = show;
show = (screen) => { _show(screen); if (screen === 'screen-home') checkSimData(); };

$('breath-vol').value = breathSnd.vol;
$('breath-vol').addEventListener('input', () => { breathSnd.vol = +$('breath-vol').value; store.set('breathVol', breathSnd.vol); });

renderWorlds();
checkSimData();
