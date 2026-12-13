/* Son guide de respiration pour le refuge « Hollow Knight » (composition originale).
 * Une nappe douce et lointaine, comme dans une grotte, qui suit la bille :
 * - inspiration : la nappe grave enfle doucement, avec un léger souffle ;
 * - expiration : elle se relâche lentement, plus longuement.
 * Pas de cloche ni de changement de hauteur (jugés « alarme » / stressants au test du 13.12).
 * Le tout s'efface avec le guide quand la crise se pose.
 */
export const BreathVoice = (() => {
  let A = null, master, verb, pad, padFilter, air, airFilter, vol = 0.6;
  const ROOT = 146.83; // ré

  function impulse(sec, decay) {
    const len = Math.floor(A.sampleRate * sec), buf = A.createBuffer(2, len, A.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  function build() {
    A = new (window.AudioContext || window.webkitAudioContext)();
    master = A.createGain(); master.gain.value = 0; master.connect(A.destination);
    verb = A.createConvolver(); verb.buffer = impulse(4, 2.2);
    const wet = A.createGain(); wet.gain.value = 0.5; verb.connect(wet); wet.connect(master);

    // nappe : ré grave, ré, la, et un ré légèrement désaccordé (battement lent)
    pad = A.createGain(); pad.gain.value = 0;
    padFilter = A.createBiquadFilter(); padFilter.type = 'lowpass'; padFilter.frequency.value = 400; padFilter.Q.value = 0.7;
    pad.connect(padFilter); padFilter.connect(master); padFilter.connect(verb);
    [[0.5, 0.35], [1, 0.25], [1.5, 0.12], [1.004, 0.15]].forEach(([m, g]) => {
      const o = A.createOscillator(); o.type = 'sine'; o.frequency.value = ROOT * m;
      const og = A.createGain(); og.gain.value = g; o.connect(og); og.connect(pad); o.start();
    });

    // souffle très léger sous la nappe
    const len = A.sampleRate * 2, nb = A.createBuffer(1, len, A.sampleRate), d = nb.getChannelData(0);
    let b = 0; for (let i = 0; i < len; i++) { b = 0.97 * b + 0.03 * (Math.random() * 2 - 1); d[i] = b * 5; }
    const ns = A.createBufferSource(); ns.buffer = nb; ns.loop = true;
    airFilter = A.createBiquadFilter(); airFilter.type = 'bandpass'; airFilter.frequency.value = 700; airFilter.Q.value = 0.7;
    air = A.createGain(); air.gain.value = 0;
    ns.connect(airFilter); airFilter.connect(air); air.connect(master); air.connect(verb); ns.start();
  }

  return {
    start() { if (!A) build(); A.resume(); },
    stop() { if (A) { master.gain.value = 0; A.suspend(); } },
    setVolume(v) { vol = v; },
    // b = { phase: 'in'|'out', u: 0..1 } ; fade = visibilité du guide (0..1)
    update(b, fade) {
      if (!A) return;
      const t = A.currentTime, u = Math.min(1, Math.max(0, b.u));
      // position sur le souffle : 0 = poumons vides, 1 = pleins
      const fill = b.phase === 'in' ? (1 - Math.cos(u * Math.PI)) / 2 : (1 + Math.cos(u * Math.PI)) / 2;
      master.gain.setTargetAtTime(vol * fade, t, 0.3);
      // nappe grave et chaude : enfle doucement à l'inspiration, se relâche à l'expiration
      pad.gain.setTargetAtTime(0.15 + 0.45 * fill, t, 0.25);
      padFilter.frequency.setTargetAtTime(220 + 450 * fill, t, 0.25);
      // souffle léger, comme une respiration calme
      air.gain.setTargetAtTime(0.08 * Math.sin(Math.PI * u), t, 0.2);
      airFilter.frequency.setTargetAtTime(b.phase === 'in' ? 450 + 250 * u : 700 - 300 * u, t, 0.2);
    },
  };
})();
