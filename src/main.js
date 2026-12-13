import './style.css';
import { BreathVoice } from './ambience.js';

/* Breather – prototype visuel
 * - Choix du refuge (Hollow Knight, ou une vidéo YouTube cadrée par l'utilisateur)
 * - Écran Breather : bille sur un cercle fin, inspiration (monte, ralentit en haut)
 *   puis expiration (redescend lentement) ; le rythme part de celui de la personne
 *   et ralentit peu à peu vers l'objectif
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
    focus: { x: 0.705, y: 0.55 }, zoom: 1, sound: 'voice' }, // son guide de respiration dans l'esprit de l'univers
  { id: 'yt', name: 'Vidéo YouTube', hint: 'Colle un lien, puis cadre ce qui sera au centre du cercle', kind: 'youtube',
    focus: { x: 0.5, y: 0.5 }, zoom: 1.1 },
];
if (!WORLDS.some((w) => w.id === store.get('world'))) store.set('world', 'hk');
// v2 : Hollow Knight dézoomé au maximum → on oublie un ancien cadrage enregistré
if (store.get('v', 1) < 2) { localStorage.removeItem('breather.frame.hk'); store.set('v', 2); }
let worldId = store.get('world', 'hk');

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
    el.addEventListener('click', () => { if (worldId !== w.id) { worldId = w.id; store.set('world', w.id); renderWorlds(); preloadWorld(); } });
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
      onReady: () => { ytReady = true; ytPlayer.setVolume(0); layoutWorld(); if (running) playWorldVideo(false); },
      onStateChange: (e) => { if (e.data === YT.PlayerState.ENDED) { ytPlayer.seekTo(ytSeg.start || 0, true); ytPlayer.playVideo(); } if (e.data === YT.PlayerState.PAUSED && running) ytPlayer.playVideo(); },
    },
  });
}

/* Recadre la vidéo 16:9 pour que le point « focus » (le personnage) tombe au centre du cercle */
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
}
window.addEventListener('resize', () => { if (running) layoutWorld(); });

/* ---------- Respiration ---------- */
let inspS = store.get('insp', 4), expS = store.get('exp', 6);
const ARC = { cx: 150, cy: 150, r: 115 };
const GAP = 0.2; // demi-coupure en radians (~11°)
// part du cercle pour l'inspiration (4 s / 6 s → 40 %) : l'arc d'inspiration est plus court
const inRatio = () => inspS / (inspS + expS);
const arcPt = (phi) => [ARC.cx - ARC.r * Math.sin(phi), ARC.cy + ARC.r * Math.cos(phi)];
function arcPath(a, b) {
  const [x1, y1] = arcPt(a), [x2, y2] = arcPt(b);
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${ARC.r} ${ARC.r} 0 ${b - a > Math.PI ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}
function drawArcs() {
  const m = 2 * Math.PI * inRatio();
  $('arc-in').setAttribute('d', arcPath(GAP, m - GAP));
  $('arc-out').setAttribute('d', arcPath(m + GAP, 2 * Math.PI - GAP));
}
/* Guide adaptatif : la bille part du rythme mesuré de la personne, un peu plus lent,
 * puis ralentit cycle après cycle vers l'objectif (inspS / expS), en allongeant
 * l'expiration par rapport à l'inspiration. Les durées changent seulement à la fin d'un cycle. */
const LEAD = 0.25;        // le guide est ~25 % plus lent que la respiration actuelle
const MIN_CYCLE = 5.5;    // jamais plus rapide que ~11 respirations/min, même en pleine crise
const MAX_STEP = 0.15;    // un cycle ne change pas de plus de 15 % d'un coup
const meas = { cycle: null, ratio: null, inStart: null, outStart: null, phase: null };
const simUser = { cycle: 3.2, ratio: 0.45 }; // respiration simulée : crise ≈ 19/min, expiration courte
const pacer = { phase: 'in', start: 0, dIn: 2, dOut: 2, cycle: 4 };

// appelé à chaque message SimData : mesure les durées réelles inspiration / expiration
function trackRespiration(phase) {
  const now = performance.now(), ph = phase === 'inhale' ? 'in' : phase === 'exhale' ? 'out' : null;
  if (!ph || ph === meas.phase) return;
  if (ph === 'in') {
    if (meas.inStart && meas.outStart > meas.inStart) {
      const cyc = (now - meas.inStart) / 1000, inh = (meas.outStart - meas.inStart) / 1000;
      if (cyc > 1.5 && cyc < 25) {
        meas.cycle = meas.cycle ? 0.5 * meas.cycle + 0.5 * cyc : cyc;
        const r = 1 - inh / cyc;
        meas.ratio = meas.ratio ? 0.5 * meas.ratio + 0.5 * r : r;
      }
    }
    meas.inStart = now;
  } else meas.outStart = now;
  meas.phase = ph;
}
const userBreath = () => (simdataLive() && meas.cycle ? { cycle: meas.cycle, ratio: meas.ratio, real: true } : { ...simUser, real: false });

function planCycle(first) {
  const user = userBreath();
  const tCycle = inspS + expS, tRatio = expS / (inspS + expS);
  let cyc = Math.min(tCycle, Math.max(user.cycle * (1 + LEAD), Math.min(tCycle, MIN_CYCLE)));
  if (!first) cyc = Math.min(pacer.cycle * (1 + MAX_STEP), Math.max(pacer.cycle * (1 - MAX_STEP), cyc));
  if (user.cycle >= tCycle) cyc = tCycle; // déjà assez lent : on garde l'objectif
  const ratio = Math.min(tRatio, Math.max(0.5, user.ratio || 0.5) + 0.05);
  pacer.cycle = cyc; pacer.dIn = cyc * (1 - ratio); pacer.dOut = cyc * ratio;
  // sans SimData : la personne simulée suit le guide avec un temps de retard
  if (!user.real) { simUser.cycle += (cyc - simUser.cycle) * 0.4; simUser.ratio += (ratio - simUser.ratio) * 0.4; }
}
function resetPacer(now) {
  simUser.cycle = 3.2; simUser.ratio = 0.45;
  planCycle(true); pacer.phase = 'in'; pacer.start = now;
}
function breathAt(now) {
  let el = (now - pacer.start) / 1000;
  if (el < 0) el = 0;
  if (pacer.phase === 'in' && el >= pacer.dIn) { pacer.phase = 'out'; pacer.start += pacer.dIn * 1000; el -= pacer.dIn; }
  if (pacer.phase === 'out' && el >= pacer.dOut) { pacer.start += pacer.dOut * 1000; el -= pacer.dOut; planCycle(false); pacer.phase = 'in'; }
  if (pacer.phase === 'in') {
    const u = Math.min(1, el / pacer.dIn);
    return { phase: 'in', u, s: inRatio() * (1 - Math.cos(u * Math.PI)) / 2 }; // bas → gauche → haut, ralentit en haut
  }
  const u = Math.min(1, el / pacer.dOut);
  return { phase: 'out', u, s: inRatio() + (1 - inRatio()) * (1 - Math.cos(u * Math.PI)) / 2 }; // haut → droite → bas, plus long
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
      trackRespiration(last.resp);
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
let running = false, lastFrame = 0;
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

  const b = breathAt(now);
  // cercle complet : part du milieu en bas, monte par la gauche (inspiration),
  // redescend par la droite (expiration, plus longue)
  const phi = 2 * Math.PI * b.s;
  const [x, y] = arcPt(phi);
  const ball = $('ball');
  ball.setAttribute('cx', x.toFixed(2)); ball.setAttribute('cy', y.toFixed(2));
  // la ligne est coupée en bas et entre inspiration et expiration : la bille s'efface en traversant ces coupures
  const toCut = Math.min(phi, 2 * Math.PI - phi, Math.abs(phi - 2 * Math.PI * inRatio()));
  ball.style.opacity = smooth(0.02, GAP * 1.8, toCut);

  const world = smooth(0.1, 0.85, stab);
  const guideFade = 1 - 0.85 * smooth(0.35, 1, stab);
  $('world-layer').style.opacity = world;
  $('guide').style.opacity = guideFade;
  $('cue').style.opacity = guideFade * (1 - smooth(0.5, 0.9, stab));
  $('cue').textContent = b.phase === 'in' ? 'Inspire' : 'Expire';
  if (currentWorld().sound === 'voice') BreathVoice.update(b, guideFade);
  else updateBreathSound(b, guideFade);

  const vol = Math.round(100 * smooth(0.05, 0.9, stab));
  if (ytPlayer && ytReady) {
    ytPlayer.setVolume(vol);
    if (ytSeg && ytSeg.end && ytPlayer.getCurrentTime() >= ytSeg.end) ytPlayer.seekTo(ytSeg.start, true);
  }

  if ($('debug').classList.contains('show')) {
    $('readout').textContent =
      `stabilisation ${stab.toFixed(2)} (cible ${target.toFixed(2)})\nunivers ${(world * 100) | 0}%  musique ${vol}%  guide ${(guideFade * 100) | 0}%` +
      `\nrespiration ${userBreath().real ? 'mesurée' : 'simulée'} ${(60 / userBreath().cycle).toFixed(1)}/min → guide ${(60 / pacer.cycle).toFixed(1)}/min (${pacer.dIn.toFixed(1)} s / ${pacer.dOut.toFixed(1)} s)` +
      (src === 'simdata' ? `\nSimData: ${last.closed ? 'déconnecté' : last.calm === undefined ? 'en attente…' : `calm ${(+last.calm).toFixed(2)} cohérence ${(+last.coh).toFixed(2)} ${Math.round(last.bpm)} bpm ${last.state || ''}${last.artifact ? ' ARTEFACT' : ''}`}` : '');
  }
}

/* ---------- Navigation ---------- */
function currentWorld() { return WORLDS.find((w) => w.id === worldId); }
// lien + segment de la vidéo du refuge
function ytInfoFor(w) {
  const raw = store.get('yt.' + w.id, w.url || '');
  const info = parseYouTube(raw);
  if (!info) return null;
  if (w.url && raw === w.url) { info.start = w.start; info.end = w.end; } // 1:00 → 14:00 pour Hollow Knight
  if (!w.fixed) { const sg = store.get('seg.' + w.id, {}); if (sg.start != null) info.start = sg.start; if (sg.end != null) info.end = sg.end; }
  return info;
}
// prépare le lecteur à l'avance pour que la vidéo démarre tout de suite au clic sur « Respirer »
let ytKey = null;
function preloadWorld() {
  const w = currentWorld(), info = w.kind === 'youtube' ? ytInfoFor(w) : null;
  if (!info) return;
  const key = info.id + ':' + info.start + ':' + info.end;
  if (key !== ytKey) { ytKey = key; prepareYouTube(info); }
}
function alertField() {
  const el = document.querySelector('.world.selected .hint');
  if (el) { el.style.color = '#f88'; setTimeout(() => (el.style.color = ''), 1500); }
}
function playWorldVideo(fromGesture = true) {
  if (!ytPlayer || !ytReady) return; // sinon onReady lancera la vidéo
  ytPlayer.setVolume(0);
  // hors d'un clic, le navigateur bloque une vidéo avec son (écran noir) : on démarre en muet
  if (!fromGesture) { ytPlayer.mute(); document.addEventListener('pointerdown', () => ytPlayer && ytPlayer.unMute(), { once: true }); }
  else ytPlayer.unMute();
  if (ytSeg.start) ytPlayer.seekTo(ytSeg.start, true);
  ytPlayer.playVideo();
}
// « Respirer » : directement dans l'exercice
$('start-btn').addEventListener('click', () => {
  const w = currentWorld();
  if (w.kind === 'youtube' && !ytInfoFor(w)) { alertField(); return; }
  preloadWorld();
  if (preview) { try { preview.destroy(); } catch {} preview = null; }
  $('yt-wrap').style.display = w.kind === 'youtube' ? 'block' : 'none';
  show('screen-breathe');
  layoutWorld();
  const now = performance.now();
  stab = 0; target = 0; validFor = 0; sessionStart = lastFrame = now;
  resetPacer(now);
  if (src === 'simdata' && (!ws || last.closed)) connectSimData();
  if (w.sound === 'voice') BreathVoice.start(); else startBreathSound();
  running = true; requestAnimationFrame(frame);
  if (w.kind === 'youtube') playWorldVideo();
});
$('stop-btn').addEventListener('click', () => {
  running = false;
  if (ytPlayer && ytReady) ytPlayer.pauseVideo();
  stopBreathSound();
  BreathVoice.stop();
  show('screen-choose');
  renderWorlds();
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
bindBreath('insp', (x) => { inspS = x; drawArcs(); });
bindBreath('exp', (x) => { expS = x; drawArcs(); });
drawArcs();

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

// vérifie au lancement (et à chaque retour au choix du refuge) que SimData envoie bien des données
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
show = (screen) => { _show(screen); if (screen === 'screen-choose') checkSimData(); };

$('breath-vol').value = breathSnd.vol;
BreathVoice.setVolume(breathSnd.vol);
$('breath-vol').addEventListener('input', () => { breathSnd.vol = +$('breath-vol').value; BreathVoice.setVolume(breathSnd.vol); store.set('breathVol', breathSnd.vol); });

renderWorlds();
checkSimData();
preloadWorld();
