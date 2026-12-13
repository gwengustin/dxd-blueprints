/* Ambiance générée pour le refuge « Hollow Knight » : grotte souterraine, mélancolique et calme.
 * Composition originale (aucune musique du jeu) : bourdon grave, air de caverne, gouttes d'eau
 * lointaines, et notes de harpe / boîte à musique en ré mineur, éparses, dans une grande réverbération.
 * level (0..1) : plus la crise se pose, plus les couches s'ajoutent et la mélodie se densifie.
 */
export const Ambience = (() => {
  let A = null, master, verb, layers = {}, level = 0, timers = [], running = false;

  function impulse(sec, decay) {
    const len = A.sampleRate * sec, buf = A.createBuffer(2, len, A.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }
  function bus(g) { const n = A.createGain(); n.gain.value = g; n.connect(master); return n; }

  function build() {
    A = new (window.AudioContext || window.webkitAudioContext)();
    master = A.createGain(); master.gain.value = 0; master.connect(A.destination);
    verb = A.createConvolver(); verb.buffer = impulse(5, 2.5);
    const wet = bus(0.9); verb.connect(wet);

    // 1. bourdon grave (ré + la), filtre qui respire très lentement
    layers.drone = bus(0);
    const lp = A.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380; lp.Q.value = 2;
    lp.connect(layers.drone); lp.connect(verb);
    const lfo = A.createOscillator(); lfo.frequency.value = 0.04;
    const lfoG = A.createGain(); lfoG.gain.value = 160; lfo.connect(lfoG); lfoG.connect(lp.frequency); lfo.start();
    [[73.42, 'sawtooth', 0.05], [110, 'triangle', 0.08], [146.83, 'sine', 0.05], [73.9, 'sawtooth', 0.04]].forEach(([f, t, g]) => {
      const o = A.createOscillator(); o.type = t; o.frequency.value = f;
      const og = A.createGain(); og.gain.value = g; o.connect(og); og.connect(lp); o.start();
    });

    // 2. air de caverne : bruit brun très filtré
    layers.air = bus(0);
    const len = A.sampleRate * 3, nb = A.createBuffer(1, len, A.sampleRate), d = nb.getChannelData(0);
    let b = 0; for (let i = 0; i < len; i++) { b = 0.985 * b + 0.015 * (Math.random() * 2 - 1); d[i] = b * 8; }
    const ns = A.createBufferSource(); ns.buffer = nb; ns.loop = true;
    const nf = A.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = 260;
    ns.connect(nf); nf.connect(layers.air); ns.start();

    // 3. gouttes et 4. mélodie : envoyées surtout dans la réverbération
    layers.drips = A.createGain(); layers.drips.gain.value = 0; layers.drips.connect(verb); layers.drips.connect(bus(0.25));
    layers.melody = A.createGain(); layers.melody.gain.value = 0; layers.melody.connect(verb); layers.melody.connect(bus(0.5));
  }

  function drip() {
    const t = A.currentTime, o = A.createOscillator(), g = A.createGain(), p = A.createStereoPanner();
    const f = 900 + Math.random() * 900;
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.45, t + 0.09);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    p.pan.value = Math.random() * 1.6 - 0.8;
    o.connect(g); g.connect(p); p.connect(layers.drips); o.start(t); o.stop(t + 0.2);
  }

  // ré mineur naturel, registre médium-aigu, sonorité de harpe / boîte à musique
  const SCALE = [293.66, 349.23, 392, 440, 523.25, 587.33, 698.46, 783.99, 880];
  let lastIdx = 3;
  function note(freq, when, vel) {
    const t = when, g = A.createGain(), p = A.createStereoPanner();
    p.pan.value = Math.random() * 0.8 - 0.4;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vel, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 3.5);
    g.connect(p); p.connect(layers.melody);
    [[1, 'sine', 1], [2, 'sine', 0.25], [3.01, 'sine', 0.08]].forEach(([m, type, a]) => {
      const o = A.createOscillator(), og = A.createGain(); o.type = type; o.frequency.value = freq * m; og.gain.value = a;
      o.connect(og); og.connect(g); o.start(t); o.stop(t + 3.6);
    });
  }
  function phrase() {
    // petite phrase de 1 à 4 notes, par pas voisins (mouvement conjoint = apaisant)
    const n = 1 + Math.floor(Math.random() * (1 + level * 3));
    let t = A.currentTime + 0.05;
    for (let i = 0; i < n; i++) {
      lastIdx = Math.max(0, Math.min(SCALE.length - 1, lastIdx + [-2, -1, -1, 1, 1, 2][Math.floor(Math.random() * 6)]));
      note(SCALE[lastIdx], t, 0.18 + Math.random() * 0.08);
      if (Math.random() < 0.3) note(SCALE[Math.max(0, lastIdx - 2)] / 2, t, 0.1); // basse douce
      t += 0.45 + Math.random() * 0.5;
    }
  }

  function loop(fn, min, max) {
    const tick = () => { if (!running) return; fn(); timers.push(setTimeout(tick, min() + Math.random() * (max() - min()))); };
    timers.push(setTimeout(tick, 500 + Math.random() * 1500));
  }

  return {
    start() {
      if (!A) build();
      A.resume(); if (running) return; running = true;
      loop(drip, () => 1800, () => 6000);
      loop(phrase, () => 5000 - level * 2500, () => 9000 - level * 4000); // plus calme = un peu plus de musique
    },
    stop() { running = false; timers.forEach(clearTimeout); timers = []; if (A) { master.gain.value = 0; A.suspend(); } },
    // vol : volume global (0..1) ; lvl : stabilisation (0..1)
    set(vol, lvl) {
      if (!A) return; level = lvl;
      const t = A.currentTime, s = (x, v) => x.gain.setTargetAtTime(v, t, 0.6);
      s(master, vol);
      s(layers.air, 0.5);                                  // présent dès le début, très bas
      s(layers.drone, Math.min(1, lvl * 1.5));             // le bourdon arrive vite
      s(layers.drips, Math.min(1, Math.max(0, lvl - 0.2) * 2));
      s(layers.melody, Math.min(1, Math.max(0, lvl - 0.35) * 2)); // la mélodie seulement quand on se pose
    },
  };
})();
