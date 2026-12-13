/* Breathing guide sounds, one per refuge (original compositions: no music from the games).
 * Each one is a soft texture meant to blend with the sound of the refuge's video:
 * a low pad with no attack and no melody, breath or wind, a crackling fire, in a reverb.
 * It follows the ball: it swells on the inhale and relaxes, more slowly, on the exhale.
 * No bells and no pitch changes (felt as an "alarm" / stressful in the 13.12 test).
 * It fades out with the guide as the crisis settles, while the video's own sound rises.
 *
 * pad     : root = fundamental (Hz), notes = [ratio, gain, waveform], cutoff = low-pass, empty → full lungs (Hz),
 *           wobble = slight tape-like drift (cents)
 * air     : breath (filtered noise) rising and falling with each phase
 * wind    : body = rumble, leaves = rustling foliage, howl = whistling wind (blizzard)
 * crackle : fire crackling (constant, does not follow the breath)
 * verb    : reverb [length (s), decay, level]
 * level   : overall gain, balanced so that every refuge has about the same loudness (K-weighted)
 */
export const PRESETS = {
  // Hollow Knight: cave; low D – D – A, plus a slightly detuned D (slow beating)
  cave: {
    level: 1,
    verb: [4, 2.2, 0.5],
    air: 0.12,
    pad: {
      root: 146.83,
      notes: [
        [0.5, 0.35],
        [1, 0.25],
        [1.5, 0.12],
        [1.004, 0.15],
      ],
      cutoff: [220, 670],
    },
  },
  // Life is Strange: warm, slightly "tape" pad (G major), breeze in the foliage
  dusk: {
    level: 1.95,
    verb: [3, 2.5, 0.45],
    wind: { body: 0.15, leaves: 0.04 },
    pad: {
      root: 98,
      notes: [
        [1, 0.25, "triangle"],
        [1.5, 0.14, "triangle"],
        [2, 0.12],
        [2.5, 0.06],
      ],
      cutoff: [300, 950],
      wobble: 3,
    },
  },
  // Minecraft: wide, calm space (C), shivering grass
  meadow: {
    level: 1.25,
    verb: [5, 2, 0.6],
    wind: { body: 0.18, leaves: 0.085 },
    pad: {
      root: 130.81,
      notes: [
        [0.5, 0.3],
        [1, 0.2],
        [1.5, 0.1],
        [2, 0.05],
      ],
      cutoff: [400, 1200],
    },
  },
  // Outer Wilds: campfire under the stars (A), night breeze
  campfire: {
    level: 1.33,
    verb: [3, 2.5, 0.35],
    wind: { body: 0.14 },
    crackle: 0.12,
    pad: {
      root: 110,
      notes: [
        [0.5, 0.3],
        [1, 0.16, "triangle"],
        [1.5, 0.08],
        [2.005, 0.05],
      ],
      cutoff: [250, 700],
    },
  },
  // The Long Dark: blizzard behind the walls, cold pad (E minor)
  snow: {
    level: 1.7,
    verb: [4, 2, 0.4],
    wind: { body: 0.75, howl: true },
    pad: {
      root: 82.41,
      notes: [
        [1, 0.25],
        [1.5, 0.14],
        [2.4, 0.07],
        [3, 0.04],
      ],
      cutoff: [200, 600],
    },
  },
  // Firewatch: warm analog synth (F major), wind in the pines
  forest: {
    level: 1.78,
    verb: [3.5, 2.2, 0.45],
    wind: { body: 0.2, leaves: 0.063 },
    pad: {
      root: 87.31,
      notes: [
        [1, 0.25, "sawtooth"],
        [1.006, 0.25, "sawtooth"],
        [1.5, 0.125, "sawtooth"],
        [2.5, 0.125],
      ],
      cutoff: [250, 850],
    },
  },
  // default (custom video): wind in the trees, no notes
  wind: {
    level: 2.65,
    verb: [2.5, 2.5, 0.3],
    wind: { body: 0.4, leaves: 0.08 },
  },
};

export const BreathVoice = (() => {
  let A = null,
    B = null,
    voice = null,
    vol = 0.6;

  /* ---------- raw material (built once) ---------- */
  const buffer = (sec, ch = 1) =>
    A.createBuffer(ch, Math.floor(A.sampleRate * sec), A.sampleRate);
  function white(sec) {
    const buf = buffer(sec),
      d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }
  // smooth random curve between -1 and 1, a new point every ~step s (gusts, rustling)
  function drift(sec, step) {
    const buf = buffer(sec),
      d = buf.getChannelData(0);
    for (let i = 0, a = 0; i < d.length;) {
      const n = Math.min(
        d.length - i,
        Math.max(1, Math.floor(A.sampleRate * step * (0.5 + Math.random()))),
      );
      const b = i + n >= d.length ? 0 : Math.random() * 2 - 1; // back to 0 at the end of the loop: no jump
      for (let k = 0; k < n; k++)
        d[i + k] = a + ((b - a) * (1 - Math.cos((Math.PI * k) / n))) / 2;
      a = b;
      i += n;
    }
    return buf;
  }
  // crackles: short bursts of noise that die out quickly, at irregular intervals
  function crackles(sec) {
    const buf = buffer(sec),
      d = buf.getChannelData(0);
    for (let i = 0; i < d.length;) {
      i += Math.floor(A.sampleRate * (0.03 + Math.random() * 0.35));
      const n = Math.floor(A.sampleRate * (0.002 + Math.random() * 0.012)),
        amp = Math.pow(Math.random(), 2.5);
      for (let k = 0; k < n && i + k < d.length; k++)
        d[i + k] = (Math.random() * 2 - 1) * amp * Math.exp((-5 * k) / n);
      i += n;
    }
    return buf;
  }
  function impulse(sec, decay) {
    const buf = buffer(sec, 2);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < d.length; i++)
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, decay);
    }
    return buf;
  }

  /* ---------- helpers ---------- */
  const gain = (v) => {
    const g = A.createGain();
    g.gain.value = v;
    return g;
  };
  const filter = (type, f, q = 0.7) => {
    const n = A.createBiquadFilter();
    n.type = type;
    n.frequency.value = f;
    n.Q.value = q;
    return n;
  };
  const chain = (...nodes) => {
    for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]);
    return nodes[nodes.length - 1];
  };

  /* ---------- building a sound ---------- */
  function build(name) {
    const p = PRESETS[name],
      v = { name, p, sources: [] };
    const loop = (buf, rate = 1) => {
      const s = A.createBufferSource();
      s.buffer = buf;
      s.loop = true;
      s.playbackRate.value = rate;
      s.start(0, Math.random() * buf.duration);
      v.sources.push(s);
      return s;
    };
    v.master = gain(0);
    v.master.connect(A.destination);
    const bus = gain(p.level);
    bus.connect(v.master);
    const verb = A.createConvolver();
    verb.buffer = impulse(p.verb[0], p.verb[1]);
    chain(verb, gain(p.verb[2]), bus);
    const out = (node) => {
      node.connect(bus);
      node.connect(verb);
    };

    if (p.pad) {
      v.pad = gain(0);
      v.padFilter = filter("lowpass", p.pad.cutoff[0]);
      out(chain(v.pad, v.padFilter));
      const wobble = p.pad.wobble && chain(loop(B.wobble), gain(p.pad.wobble));
      for (const [m, g, type = "sine"] of p.pad.notes) {
        const o = A.createOscillator();
        o.type = type;
        o.frequency.value = p.pad.root * m;
        if (wobble) wobble.connect(o.detune);
        chain(o, gain(g), v.pad);
        o.start();
        v.sources.push(o);
      }
    }
    if (p.air) {
      v.airFilter = filter("bandpass", 700);
      v.air = gain(0);
      out(chain(loop(B.white), v.airFilter, v.air));
    }
    if (p.wind) {
      const w = p.wind,
        gust = loop(B.gusts);
      // rumble: gusts open it up and make it louder (x0.55 to x1.45)
      v.windFilter = filter(
        w.howl ? "bandpass" : "lowpass",
        400,
        w.howl ? 3 : 0.5,
      );
      chain(gust, gain(w.howl ? 200 : 150), v.windFilter.frequency);
      const gustAmp = gain(1);
      chain(gust, gain(0.45), gustAmp.gain);
      v.wind = gain(0);
      out(chain(loop(B.white), v.windFilter, gustAmp, v.wind));
      if (w.leaves) {
        // foliage: high noise that flutters, more during gusts
        const flutter = gain(1);
        chain(loop(B.flutter), gain(0.6), flutter.gain);
        chain(gust, gain(0.3), flutter.gain);
        v.leaves = gain(0);
        out(
          chain(
            loop(B.white),
            filter("highpass", 1800),
            filter("lowpass", 6500),
            flutter,
            v.leaves,
          ),
        );
      }
    }
    if (p.crackle) {
      chain(
        loop(B.crackles),
        filter("highpass", 400),
        filter("lowpass", 4000),
        gain(p.crackle),
        bus,
      );
    }
    return v;
  }
  function release(v) {
    const t = A.currentTime;
    v.master.gain.cancelScheduledValues(t);
    v.master.gain.setTargetAtTime(0, t, 0.1);
    setTimeout(() => {
      v.sources.forEach((s) => {
        try {
          s.stop();
        } catch {}
      });
      v.master.disconnect();
    }, 800);
  }

  return {
    // name: a PRESETS key (wind in the trees if unknown)
    start(name) {
      if (!A) {
        A = new (window.AudioContext || window.webkitAudioContext)();
        B = {
          white: white(6),
          gusts: drift(40, 4),
          flutter: drift(15, 0.12),
          wobble: drift(20, 2.5),
          crackles: crackles(12),
        };
      }
      if (!PRESETS[name]) name = "wind";
      if (!voice || voice.name !== name) {
        if (voice) release(voice);
        voice = build(name);
      }
      A.resume();
    },
    stop() {
      if (!A) return;
      if (voice) {
        voice.master.gain.cancelScheduledValues(0);
        voice.master.gain.value = 0;
      }
      A.suspend();
    },
    setVolume(v) {
      vol = v;
    },
    // fades the current sound out over sec seconds (stop() can follow once it is silent)
    fadeOut(sec) {
      if (!voice) return;
      const g = voice.master.gain,
        t = A.currentTime;
      g.cancelScheduledValues(t);
      g.setValueAtTime(g.value, t);
      g.linearRampToValueAtTime(0, t + sec);
    },
    // b = { phase: 'in'|'out', u: 0..1 }; fade = guide visibility (0..1)
    update(b, fade) {
      if (!voice) return;
      const v = voice,
        p = v.p,
        t = A.currentTime,
        u = Math.min(1, Math.max(0, b.u));
      const to = (param, value, tau) => param.setTargetAtTime(value, t, tau);
      // position in the breath: 0 = empty lungs, 1 = full
      const fill =
        b.phase === "in"
          ? (1 - Math.cos(u * Math.PI)) / 2
          : (1 + Math.cos(u * Math.PI)) / 2;
      to(v.master.gain, vol * fade, 0.3);
      if (v.pad) {
        // low, warm pad: swells gently on the inhale, relaxes on the exhale
        const [lo, hi] = p.pad.cutoff;
        to(v.pad.gain, 0.15 + 0.45 * fill, 0.25);
        to(v.padFilter.frequency, lo + (hi - lo) * fill, 0.25);
      }
      if (v.air) {
        // light breath, like calm breathing
        to(v.air.gain, p.air * Math.sin(Math.PI * u), 0.2);
        to(
          v.airFilter.frequency,
          b.phase === "in" ? 450 + 250 * u : 700 - 300 * u,
          0.2,
        );
      }
      if (v.wind) {
        // the wind rises on the inhale and dies down on the exhale
        to(v.wind.gain, p.wind.body * (0.35 + 0.65 * fill), 0.35);
        to(
          v.windFilter.frequency,
          p.wind.howl ? 380 + 420 * fill : 260 + 700 * fill,
          0.35,
        );
      }
      if (v.leaves)
        to(v.leaves.gain, p.wind.leaves * (0.15 + 0.85 * fill), 0.35);
    },
  };
})();
