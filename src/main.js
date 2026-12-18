// the shared styles first: each prototype's own styles (imported by its code) come after them
import "./shared/style.css";
import { current, drawArcs, openLanding } from "./shared/app.js";
import { $ } from "./shared/dom.js";
import { Settings } from "./shared/settings.js";
import { MINE } from "./shared/worlds.js";
// in this order: their screens go into the page in the order of index.html before the split
import { openV1 } from "./v1/v1.js";
import { openGames } from "./v4/choice.js";
import { openRefugeHome } from "./v2/create.js";

/* Virtual refuge – visual prototype: the landing and the router. Each prototype has its own folder:
 * - src/v1: YouTube video (refuge choice on tiles: game videos or a YouTube link)
 * - src/v2: Create your refuge (a picture + music or a game's place, symptoms, calibration)
 * - src/v4: In game parallax (game choice, and the game page game.html: src/v4/game.js)
 * - src/shared: what they share (breathing screen and app shell app.js, biodata, settings, sounds, particles)
 * - Breathing screen: a ball on a thin circle, inhale (rises, slows down at the top)
 *   then exhale (comes back down slowly); the pace starts from the person's own
 *   and slows down little by little towards the target
 * - The more the crisis settles (src/biodata.js), the more the refuge appears, the music rises
 *   and the breathing guide fades out.
 * Shared with the game page: biodata.js (SimData / simulation → calm), settings.js (⚙ panel), store.js.
 */

// "v1", "v2", "v4" or "v4/<id>" (older links too: "create", "parallax", "game"); anything else: the landing.
// The public site (vite.config.js, mode "public") has only v2: it always opens there
function route(r) {
  if (__PUBLIC__) return openRefugeHome("create");
  const [top, id] = r.split("/");
  if (["v4", "parallax", "game"].includes(top)) return openGames(id);
  const open = {
    v1: openV1,
    v2: () => openRefugeHome("create"),
    create: () => openRefugeHome("create"),
  }[top];
  (open || openLanding)();
}
document
  .querySelectorAll("#tracks button")
  .forEach((b) => b.addEventListener("click", () => route(b.dataset.go)));

drawArcs(); // again, now that every prototype's screens are in the page (home, calibration, framing arcs)

// first screen: from the address (#v1, #v2, #v4, #v4/hk: the game page comes back there), landing otherwise
route(location.hash.slice(1));
Settings.probe(); // is SimData running? (otherwise the simulation is used)

/* Reset of prototype 2 or 3 (first tap asks, second tap within 3 s resets), settings kept */
{
  const btn = $("reset-proto");
  let armed = 0;
  btn.addEventListener("click", () => {
    if (performance.now() - armed > 3000) {
      armed = performance.now();
      btn.textContent = "Reset? Tap again";
      setTimeout(() => (btn.textContent = "Reset"), 3000);
      return;
    }
    armed = 0;
    btn.textContent = "Reset";
    const keys = Object.keys(localStorage);
    if (current === "screen-games") {
      // In game (or Parallax): the refuge page starts over (tutorial, symptoms, places, saved refuge)
      const pre = "bench-parallax.";
      keys.filter((k) => k.startsWith(pre) || k === "refuge.bench").forEach((k) => localStorage.removeItem(k));
    } else {
      // Create your refuge: its video or picture, excerpt, framing and symptoms
      // (and the mock-up streaming accounts, so that "Connect" can be shown again)
      keys
        .filter((k) => k.startsWith("breather.") && (k.includes("." + MINE.id) || k.startsWith("breather.connected.")))
        .forEach((k) => localStorage.removeItem(k));
      openRefugeHome("create");
    }
  });
}

/* quick controls (top right): they drive the settings panel's own inputs, so both stay in step */
{
  const panel = (id) => Settings.el?.querySelector("#" + id);
  const vibe = $("q-vibe");
  const syncVibe = () => vibe.classList.toggle("on", !!panel("opt-vibe")?.checked);
  vibe.addEventListener("click", () => {
    const box = panel("opt-vibe");
    if (!box) return;
    box.checked = !box.checked;
    box.dispatchEvent(new Event("change"));
    syncVibe();
  });
  syncVibe();
  for (const [q, id] of [
    ["q-music", "music-vol"],
    ["q-guide", "guide-vol"],
  ]) {
    const wrap = $(q),
      slider = wrap.querySelector("input");
    slider.value = panel(id)?.value ?? 0.6;
    const zero = () => wrap.classList.toggle("zero", +slider.value === 0); // icon struck through at 0
    zero();
    wrap.querySelector("button").addEventListener("click", () => {
      const open = !wrap.classList.contains("open");
      document.querySelectorAll("#quick .q.open").forEach((o) => o.classList.remove("open"));
      wrap.classList.toggle("open", open);
      slider.value = panel(id)?.value ?? slider.value;
    });
    slider.addEventListener("input", () => {
      const inp = panel(id);
      if (!inp) return;
      inp.value = slider.value;
      zero();
      inp.dispatchEvent(new Event("input"));
      if (+slider.value > 0 && Settings.muted) Settings.setMuted(false);
    });
  }
}
