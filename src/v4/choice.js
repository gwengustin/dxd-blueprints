import { current, onLeave, setRoute, show } from "../shared/app.js";
import { $ } from "../shared/dom.js";
import { Settings } from "../shared/settings.js";
import { WORLDS, gamePhoto } from "../shared/worlds.js";
import { SCENES, drawScene, loadScene, sceneCam } from "./parallax.js";
import screens from "./screens.html?raw";
import "./choice.css";

// its screens, before the shared breathing screen (index.html)
$("screen-breathe").insertAdjacentHTML("beforebegin", screens);

// parallax: the same game choice, but Hollow Knight is drawn in parallax (src/parallax.js): its tile shows the Hot Spring
// scene at the fountain (no video picture; the Hot Spring video only plays for its sound), it opens the parallax game page
const BENCH_PARALLAX = {
  hk: { page: "./game.html?parallax", scene: "hot-spring", sound: "shared/audio/hk-hs-bg.mp3" },
};
// Hollow Knight refuges (Gwen 20.12, from the "Zones Hollow Knight par symptôme (v2)" artifact; the places by symptom
// are offered in Face it, src/v4/game.js): preview only, a picture and the place's name, no parallax and no game page yet. Pictures in public/v4/assets/zones/
// (git-ignored like the other Hollow Knight assets).
const HK_ZONES = [
  ["Refuge", [["Banc de Quirrel", "refuge_quirrel"], ["Source chaude de Nid-Profond", "refuge_hotspring"],
    ["Maison du Plaisir", "refuge_pleasure"], ["Banc vitré des Jardins de la Reine", "refuge_queens"],
    ["Vertchemin", "refuge_greenpath"], ["Lac Bleu", "refuge_bluelake"]]],
].flatMap(([symptom, places]) =>
  places.map(([name, img]) => ({ id: `hkz-${symptom.slice(0, 4).toLowerCase()}-${img}`, name, symptom, zone: img })),
);
const gameTrack = "v4"; // the address of the game choice (#v4/<game>); it leads to the parallax game page
// game choice order: Minecraft first, then the two Hollow Knight, then the rest as in WORLDS (Gwen, 15.12)
const GAMES = (() => {
  const first = ["mc", "hk"],
    g = WORLDS.filter((w) => !w.custom && !w.pickOnly && w.id !== "hks");
  return [
    ...first.map((id) => g.find((w) => w.id === id)).filter(Boolean),
    ...HK_ZONES,
    ...g.filter((w) => !first.includes(w.id)),
  ];
})();

/* In game parallax (v4): game choice, one game per screen (its photo and music), swipe or the side arrows to change game,
 * "Save as refuge" opens the game page (games with a bench place) or a breathing session in that world */
let gameIdx = 0;
function openGames(id) {
  const i = GAMES.findIndex((g) => g.id === id);
  if (i >= 0) gameIdx = i;
  show("screen-games");
  const box = $("games");
  box.innerHTML = "";
  GAMES.forEach((g) => {
    if (BENCH_PARALLAX[g.id]) return box.appendChild(parallaxSlide(g, BENCH_PARALLAX[g.id]));
    const sl = document.createElement("div");
    sl.className = "game-slide";
    if (g.zone) {
      // a Hollow Knight place by symptom: its picture and name only (preview), with Hollow Knight's spring sound
      sl.innerHTML = `<img class="bg" alt="" src="v4/assets/zones/${g.zone}.jpg">
        <audio class="snd" muted loop preload="none" src="${BENCH_PARALLAX.hk.sound}"></audio>
        <h1 class="game-name">${g.name}<span class="game-zone">Hollow Knight · ${g.symptom}</span></h1>
        <button class="game-save" disabled>Save as refuge</button>`;
      return box.appendChild(sl);
    }
    // the game's photo (public/games) and its music (public/audio, no video: lighter on a phone)
    sl.innerHTML = `<img class="bg" alt="" src="${gamePhoto(g)}">
      <audio class="snd" muted loop preload="none" src="shared/audio/${g.id}.mp3"></audio>
      <h1 class="game-name">${g.name}</h1>
      <button class="game-save">Save as refuge</button>`;
    // only the games with a game page (a bench place): the others show it greyed, not clickable
    const save = sl.querySelector(".game-save");
    save.disabled = true; // only Hollow Knight has a game page (its parallax tile above)
    box.appendChild(sl);
  });
  goGame(gameIdx);
}
// parallax: a tile drawn in parallax, as the game page opens (the character in the fountain, sparks drifting up);
// its <video> stays for the game's sound only (hidden), so the tile plays and fades like the others
function parallaxSlide(g, b) {
  const sl = document.createElement("div");
  sl.className = "game-slide fountain";
  sl.innerHTML = `<canvas class="bg pv-scene"></canvas>
    <audio class="snd" muted loop preload="none" src="${b.sound}"></audio>
    <div class="pv-hero"><img alt="" src="v4/assets/hero/idle_01.png"></div>
    <h1 class="game-name">${g.name}</h1>
    <button class="game-save">Save as refuge</button>`;
  sl.querySelector(".game-save").addEventListener("click", () => saveGame(g));
  const cv = sl.querySelector("canvas"),
    ctx = cv.getContext("2d");
  let scene = null;
  loadScene(SCENES[b.scene]).then((s) => (scene = s));
  const draw = (now) => {
    if (!sl.isConnected) return; // the game choice was left or rebuilt
    requestAnimationFrame(draw);
    const W = cv.clientWidth,
      H = cv.clientHeight,
      dpr = Math.min(2, devicePixelRatio || 1);
    if (!scene || !W || !H) return;
    if (cv.width !== Math.round(W * dpr)) (cv.width = Math.round(W * dpr)), (cv.height = Math.round(H * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#0b0f22";
    ctx.fillRect(0, 0, W, H);
    // the camera on the fountain (the middle of the spring), as on the game page
    const cam = sceneCam(scene, 0.485 * scene.w, W / H);
    drawScene(ctx, W, H, scene, cam, now, false);
    drawScene(ctx, W, H, scene, cam, now, true);
  };
  requestAnimationFrame(draw);
  return sl;
}
// the parallax tile as it is on screen (scene, its two vignettes, the character wading), as a JPEG data URL: the
// game page shows it first, so that the passage from the game choice never goes through black
function tileSnapshot(sl) {
  const cv = sl.querySelector("canvas.pv-scene");
  if (!cv || !cv.width) return null;
  const box = cv.getBoundingClientRect(),
    k = cv.width / box.width,
    W = cv.width,
    H = cv.height,
    out = document.createElement("canvas");
  out.width = W;
  out.height = H;
  const g = out.getContext("2d");
  g.drawImage(cv, 0, 0);
  // ::after: circle at 50% 62%, transparent 26% → black 0.82 at 80% (of the distance to the farthest corner)
  let cx = W / 2,
    cy = 0.62 * H,
    R = Math.hypot(W / 2, cy);
  let v = g.createRadialGradient(cx, cy, 0, cx, cy, R);
  v.addColorStop(0.26, "rgba(0,0,0,0)");
  v.addColorStop(0.8, "rgba(0,0,0,0.82)");
  v.addColorStop(1, "rgba(0,0,0,0.82)");
  g.fillStyle = v;
  g.fillRect(0, 0, W, H);
  // ::before: 160 % box, circle at its centre, transparent 30 % → black 0.75 at 70 %, breathing in scale
  const m = getComputedStyle(sl, "::before").transform.match(/matrix\(([-\d.e]+)/),
    s = m ? +m[1] : 1;
  cy = H / 2;
  R = Math.hypot(0.8 * W, 0.8 * H) * s;
  v = g.createRadialGradient(cx, cy, 0, cx, cy, R);
  v.addColorStop(0.3, "rgba(0,0,0,0)");
  v.addColorStop(0.7, "rgba(0,0,0,0.75)");
  v.addColorStop(1, "rgba(0,0,0,0.75)");
  g.fillStyle = v;
  g.fillRect(0, 0, W, H);
  // the character, clipped at the water line like its box
  const hb = sl.querySelector(".pv-hero"),
    im = hb?.querySelector("img");
  if (im?.complete) {
    const c = hb.getBoundingClientRect(),
      r = im.getBoundingClientRect();
    g.save();
    g.beginPath();
    g.rect((c.left - box.left) * k, (c.top - box.top) * k, c.width * k, c.height * k);
    g.clip();
    g.drawImage(im, (r.left - box.left) * k, (r.top - box.top) * k, r.width * k, r.height * k);
    g.restore();
  }
  try {
    return out.toDataURL("image/jpeg", 0.85);
  } catch {
    return null;
  }
}
// idle animation of the preview's character (6 frames/s, like the game page)
setInterval(() => {
  const k = (Math.floor(performance.now() / 166) % 5) + 1;
  document.querySelectorAll(".pv-hero img").forEach((im) => (im.src = `v4/assets/hero/idle_0${k}.png`));
}, 166);
function goGame(i) {
  // no wrap-around: the first and last games stop there (their arrow is hidden)
  gameIdx = Math.max(0, Math.min(GAMES.length - 1, i));
  $("game-prev").style.visibility = gameIdx === 0 ? "hidden" : "";
  $("game-next").style.visibility = gameIdx === GAMES.length - 1 ? "hidden" : "";
  setRoute(gameTrack + "/" + GAMES[gameIdx].id);
  const box = $("games");
  box.style.transform = `translateX(${-100 * gameIdx}%)`;
  box.querySelectorAll(".game-slide").forEach((sl, k) => {
    const v = sl.querySelector(".snd");
    if (k === gameIdx) {
      // each game plays with its own sound (its video's), faded in; the others fade out
      v.muted = false;
      fadeVol(v, gameVol(), 1.2);
      v.play().then(() => sl.classList.add("playing")).catch(() => {
        // no sound allowed yet (no touch on this page): play muted, sound on the first touch
        v.muted = true;
        tapForSound();
        v.play().then(() => sl.classList.add("playing")).catch(() => {});
      });
    } else fadeVol(v, 0, 0.6, () => v.pause());
  });
}
// volume fades of the game choice's videos
const GAME_VOL = 1;
const gameVol = () => (Settings.muted ? 0 : GAME_VOL * Settings.musicVolume); // the "video sound" setting
Settings.onSound(() => {
  const v = document.querySelectorAll(".game-slide .snd")[gameIdx];
  if (v && !v.paused && current === "screen-games") v.volume = gameVol();
});
function fadeVol(v, to, s, done) {
  cancelAnimationFrame(v._fade);
  const from = v.volume,
    t0 = performance.now();
  const step = (now) => {
    const k = Math.min(1, (now - t0) / 1000 / s);
    v.volume = Math.max(0, Math.min(1, from + (to - from) * k));
    if (k < 1) v._fade = requestAnimationFrame(step);
    else done && done();
  };
  if (to > 0 && v.paused) v.volume = 0, (v._fade = requestAnimationFrame(step));
  else v._fade = requestAnimationFrame(step);
}
function stopGameSound(s = 0.6) {
  document.querySelectorAll(".game-slide .snd").forEach((v) => fadeVol(v, 0, s, () => v.pause()));
}
// browsers refuse sound before the first touch / click / key on the page (autoplay rule):
// the video then plays muted with a "Tap for sound" hint, and the first touch turns the sound on
const soundOn = () => {
  const v = document.querySelectorAll(".game-slide .snd")[gameIdx];
  document.getElementById("tap-sound")?.remove();
  if (v && v.muted && current === "screen-games") {
    v.muted = false;
    v.volume = 0;
    v.play().catch(() => {});
    fadeVol(v, gameVol(), 1.2);
  }
};
window.addEventListener("pointerdown", soundOn, true);
window.addEventListener("keydown", soundOn, true);
function tapForSound() {
  if (document.getElementById("tap-sound")) return;
  const t = document.createElement("div");
  t.id = "tap-sound";
  t.textContent = "Tap for sound";
  t.style.cssText =
    "position:fixed;top:calc(env(safe-area-inset-top) + 14px);left:50%;transform:translateX(-50%);z-index:20;" +
    "font-size:.85rem;color:#ddd;letter-spacing:.05em;opacity:.8;pointer-events:none;text-shadow:0 0 8px #000";
  document.body.appendChild(t);
}
function saveGame(g) {
  const bp = BENCH_PARALLAX[g.id];
  if (bp) {
    // no black: only the interface fades out, the scene stays; the game page opens on a snapshot of this tile
    // and cross-fades into its own scene while its interface fades in
    document.body.classList.add("ui-out");
    stopGameSound(0.6);
    setTimeout(() => {
      const sl = document.querySelectorAll(".game-slide")[gameIdx],
        snap = sl && tileSnapshot(sl);
      try {
        // with where the tile was in the window (on a computer the game choice is a phone-sized frame, the game
        // page fills the window): the game page puts the picture back at the same place and size, so nothing zooms
        const r = sl.getBoundingClientRect();
        if (snap)
          sessionStorage.setItem(
            "parallax-snap",
            JSON.stringify({ src: snap, x: r.left, y: r.top, w: r.width, h: r.height, vw: innerWidth, vh: innerHeight }),
          );
      } catch {}
      location.href = bp.page;
    }, 550);
    return;
  }
}
$("game-prev").addEventListener("click", () => goGame(gameIdx - 1));
$("game-next").addEventListener("click", () => goGame(gameIdx + 1));
{
  // swipe
  let x0 = null;
  const sc = $("screen-games");
  sc.addEventListener("pointerdown", (e) => (x0 = e.clientX));
  sc.addEventListener("pointerup", (e) => {
    if (x0 == null) return;
    const dx = e.clientX - x0;
    x0 = null;
    if (Math.abs(dx) > 40) goGame(gameIdx + (dx < 0 ? 1 : -1));
  });
}
// no back arrow on the game choice (Gwen 18.12): Reset and ⚙ stay; the URL leads back to the landing
// coming back to the game choice from the history (page kept in memory): its interface is shown again
addEventListener("pageshow", () => document.body.classList.remove("ui-out"));
onLeave["screen-games"] = () => (stopGameSound(0.4), document.getElementById("tap-sound")?.remove()); // leaving the game choice (back, or a session): its sound fades

export { openGames };
