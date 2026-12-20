/* Optional companions of the breathing guide (settings panel), part of the guide like the circle and
 * its sound: they fade with it as calm settles, and come back with it if calm drops.
 * - brightness: the screen brightens on the inhale and dims on the exhale
 * - vibration: a soft pulse when the inhale starts, a lighter tick when the exhale starts; v2 (swell): the
 *   exhale starts with a longer, steady, lighter vibration instead (android/…/VibePlugin.java), clearly not the inhale
 * - glyph (Nothing phone, Android app only, android/…/GlyphPlugin.java), one effect or "none":
 *   - "strip": the C strip of the Glyph fills up on the inhale and empties on the exhale
 *   - "glow": every Glyph LED glows up on the inhale and fades on the exhale
 *   - "around": the B, C then A strips fill one after the other around the camera on the inhale,
 *     and empty back on the exhale; it always goes all the way round (more slowly as the breathing
 *     slows down), only its brightness fades with the guide
 * - torch: the flashlight glows up on the inhale and fades on the exhale (Android app, when its
 *   strength can be set: android/…/TorchPlugin.java)
 * The Glyph and the flashlight glide to each level the page sends at a steady pace on the phone
 * (android/…/SmoothLight.java), so they stay smooth even when the page's frames are uneven.
 * In the Android app they use native plugins (real screen brightness); in a browser, brightness is
 * simulated with a dark veil (a real light reduction on OLED screens) and vibration uses
 * navigator.vibrate (Android browsers only). */
import { Capacitor, registerPlugin } from "@capacitor/core";
import { Haptics, ImpactStyle } from "@capacitor/haptics";

const native = Capacitor.isNativePlatform();
// the app's own plugin (android/…/BrightnessPlugin.java): brightness of the app's window, -1 = the user's own
const Brightness = registerPlugin("Brightness");
// the app's own plugin (android/…/GlyphPlugin.java): Glyph lights of a Nothing phone, 0..1
const Glyph = registerPlugin("Glyph");
// the app's own plugin (android/…/TorchPlugin.java): flashlight strength, 0..1
const Torch = registerPlugin("Torch");
// the app's own plugin (android/…/VibePlugin.java): a vibration with a strength (segments of 0..255)
const Vibe = registerPlugin("Vibe");
const HI = 0.8; // brightness at the top of the inhale, and once calm (native, 0..1)
const LO = 0.3; // brightness at the end of the exhale, guide fully present
const VEIL = 0.45; // browser: veil opacity at the end of the exhale, guide fully present
const MIN_GAP = 80; // ms between two native brightness changes
const MIN_PRESENCE = 0.3; // no vibration once the guide has mostly faded
const LIGHT_GAP = 40; // ms between two levels sent to the Glyph or the flashlight (they glide in between)

// the Glyph companion is offered in the Android app only
export const glyphSupported = native;
// the flashlight companion: Android app, flashlight whose strength can be set
export const torchSupported = () =>
  native
    ? Torch.info()
        .then((r) => !!r.available)
        .catch(() => false)
    : Promise.resolve(false);

let lastLevel = null,
  lastSet = 0,
  lastPhase = null,
  touched = false;
// sends levels to a light plugin (Glyph, Torch): at most one every LIGHT_GAP ms, only when they change
function lightSender(plugin) {
  let last = null,
    lastSet = 0,
    lit = false;
  return {
    set(level, extra) {
      const now = performance.now();
      if (last !== null && Math.abs(level - last) < 0.005) return;
      if (now - lastSet < LIGHT_GAP) return;
      last = level;
      lastSet = now;
      lit = true;
      plugin.set({ level, ...extra }).catch(() => {});
    },
    off() {
      last = null;
      if (!lit) return;
      lit = false;
      plugin.off().catch(() => {});
    },
  };
}
const glyphLight = lightSender(Glyph),
  torchLight = lightSender(Torch);

function setLevel(level) {
  const now = performance.now();
  if (lastLevel !== null && Math.abs(level - lastLevel) < 0.01) return;
  if (now - lastSet < MIN_GAP) return;
  lastLevel = level;
  lastSet = now;
  touched = true;
  Brightness.set({ level }).catch(() => {});
}
/* v2's exhale (Gwen 18.12: different from the inhale, longer and lighter; the two taps were too subtle): one
 * steady, light vibration of about a second, weaker than the inhale's pulse. A single strength: the earlier
 * swell (ten 50 ms steps rising then falling) felt jerky, each step being a jolt of the motor */
const SWELL_MS = 900, // Gwen 18.12: a bit longer and not strong (was 500 ms at 100)
  SWELL_AMP = 60, // 0..255, the inhale's pulse is the phone's default (full) strength
  SWELL_FALLBACK_MS = 40; // no strength control: one buzz shorter than the inhale's 70 ms
function swell() {
  if (native)
    Vibe.wave({ timings: [SWELL_MS], amplitudes: [SWELL_AMP], fallback: SWELL_FALLBACK_MS }).catch(() =>
      Haptics.vibrate({ duration: SWELL_FALLBACK_MS }).catch(() => {}),
    );
  else if (navigator.vibrate) navigator.vibrate(SWELL_FALLBACK_MS); // a browser cannot set the strength
}
function pulse(phase, soft) {
  if (phase === "out" && soft) return swell();
  if (phase === "in")
    Haptics.vibrate({ duration: 70 }).catch(() => {}); // soft, longer: start of the inhale
  else {
    // start of the exhale: two short taps (a "light impact" is not felt on every phone)
    Haptics.vibrate({ duration: 35 }).catch(() => {});
    setTimeout(() => Haptics.vibrate({ duration: 35 }).catch(() => {}), 140);
  }
}

export const Companion = {
  brightness: false,
  vibration: false,
  glyph: "none", // "none" | "strip" | "glow" | "around"
  torch: false,
  // b = { phase: 'in'|'out', u: 0..1 } (the ball's own position); presence = guide visibility (0..1);
  // softOut: v2's exhale vibration, long and light (see swell)
  update(b, presence, veil, softOut = false) {
    const fill =
      b.phase === "in"
        ? (1 - Math.cos(b.u * Math.PI)) / 2
        : (1 + Math.cos(b.u * Math.PI)) / 2;
    const dim = (1 - fill) * presence; // 0 = full brightness, 1 = dimmest
    if (this.brightness && veil) {
      if (native) setLevel(HI - (HI - LO) * dim);
      else veil.style.opacity = (VEIL * dim).toFixed(3);
    }
    // the Glyph follows the breath and fades with the guide as calm settles
    if (native && this.glyph === "around")
      glyphLight.set(fill, { mode: "around", strength: presence });
    else if (native && this.glyph !== "none")
      glyphLight.set(fill * presence, { mode: this.glyph });
    if (native && this.torch) torchLight.set(fill * presence);
    if (this.vibration && b.phase && b.phase !== lastPhase)
      if (presence > MIN_PRESENCE) pulse(b.phase, softOut);
    lastPhase = b.phase;
  },
  // end of the session or companion turned off: the user's own brightness comes back
  stop(veil) {
    lastPhase = null;
    lastLevel = null;
    if (veil) veil.style.opacity = 0;
    if (native) {
      glyphLight.off();
      torchLight.off();
    }
    if (native && touched) {
      touched = false;
      Brightness.set({ level: -1 }).catch(() => {});
    }
  },
};
