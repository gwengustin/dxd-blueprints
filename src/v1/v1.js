import { T } from "../shared/tracks.js";
import { backTo, fmtTime, frameRect, framing, loadYtApi, onLeave, openLanding, parseTime, parseYouTube, preloadWorld, px, resetCover, setRoute, setWorldId, show, startSession, updateCover, worldId } from "../shared/app.js";
import { $ } from "../shared/dom.js";
import { store } from "../shared/store.js";
import { CUSTOM, WORLDS } from "../shared/worlds.js";
import screens from "./screens.html?raw";
import "./v1.css";

// its screens, before the shared breathing screen (index.html)
$("screen-breathe").insertAdjacentHTML("beforebegin", screens);
$("start-btn").addEventListener("click", () => startSession("v1"));

/* Framing preview (custom YouTube video) */
let preview = null,
  previewTimer = null;
function layoutPreview() {
  const box = document.querySelector(".preview");
  if (!box) return;
  const ph = $("phone");
  box.style.aspectRatio = ph.clientWidth + " / " + ph.clientHeight; // same shape as the screen
  const ifr = box.querySelector("iframe");
  if (!ifr) return;
  const W = box.clientWidth,
    H = box.clientHeight;
  Object.assign(ifr.style, px(frameRect(W, H, W / 2, H / 2, framing(CUSTOM))));
}
async function loadPreview(url) {
  const info = parseYouTube(url);
  const sg = store.get("seg." + CUSTOM.id, {});
  if (info && sg.start != null) info.start = sg.start;
  const box = document.querySelector(".preview");
  if (!box) return;
  if (preview) {
    try {
      preview.destroy();
    } catch {}
    preview = null;
  }
  box.querySelector(".pv").innerHTML = '<div id="yt-preview"></div>';
  resetCover(box.querySelector(".yt-cover"));
  box.classList.toggle("empty", !info);
  if (!info) return;
  await loadYtApi();
  preview = new YT.Player("yt-preview", {
    videoId: info.id,
    playerVars: {
      autoplay: 1,
      mute: 1,
      controls: 0,
      disablekb: 1,
      modestbranding: 1,
      rel: 0,
      playsinline: 1,
      loop: 1,
      playlist: info.id,
      start: info.start,
      iv_load_policy: 3,
      fs: 0,
    },
    events: {
      onReady: (e) => {
        e.target.mute();
        e.target.playVideo();
        layoutPreview();
      },
      onStateChange: (e) => updateCover(box.querySelector(".yt-cover"), e.data),
    },
  });
}

// refuge tiles (preview framed as in the exercise), then the custom video at the very bottom
function renderWorlds() {
  const box = $("worlds");
  box.innerHTML = "";
  if (preview) {
    try {
      preview.destroy();
    } catch {}
    preview = null;
  }
  for (const w of WORLDS) {
    if (w.hidden) continue;
    const el = document.createElement("div");
    el.className =
      "world " +
      (w.custom ? "custom" : "tile") +
      (w.id === worldId ? " selected" : "");
    el.dataset.id = w.id;
    if (w.custom) {
      el.innerHTML = `<div class="name">${w.name}</div><div class="hint">${w.hint}</div>`;
      el.appendChild(customEditor(w));
    } else {
      el.innerHTML = `<img alt="" src="https://i.ytimg.com/vi/${w.video}/${w.thumb}.jpg"><span class="name">${w.name}</span>`;
    }
    el.addEventListener("click", () => selectWorld(w.id));
    box.appendChild(el);
  }
  requestAnimationFrame(() => {
    layoutTiles();
    layoutPreview();
  });
  if (worldId === CUSTOM.id)
    setTimeout(() => loadPreview(store.get("yt." + CUSTOM.id, "")), 0);
}
// the tiles' size can change without a window resize (landscape: the YouTube link's editor opens beside them)
new ResizeObserver(() => layoutTiles()).observe($("worlds"));
function layoutTiles() {
  document.querySelectorAll("#worlds .tile").forEach((el) => {
    const W = el.clientWidth,
      H = el.clientHeight,
      w = WORLDS.find((x) => x.id === el.dataset.id);
    Object.assign(
      el.querySelector("img").style,
      px(frameRect(W, H, W / 2, H / 2, framing(w))),
    );
  });
}
function selectWorld(id) {
  if (worldId === id) return;
  setWorldId(id);
  store.set("world", id);
  document
    .querySelectorAll("#worlds .world")
    .forEach((el) => el.classList.toggle("selected", el.dataset.id === id));
  if (id === CUSTOM.id) {
    loadPreview(store.get("yt." + id, ""));
    requestAnimationFrame(() => {
      layoutPreview();
      document
        .querySelector(".world.custom")
        .scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  } else if (preview) {
    try {
      preview.destroy();
    } catch {}
    preview = null;
  }
  preloadWorld();
}
// link, excerpt and framing of the custom video (visible when it is selected)
function customEditor(w) {
  const ed = document.createElement("div");
  ed.className = "editor";
  const f = framing(w);
  ed.innerHTML = `
    <input class="url" placeholder="https://www.youtube.com/watch?v=…">
    <div class="seg">
      <label>Start <input class="t" data-k="start" placeholder="0:00"></label>
      <label>End <input class="t" data-k="end" placeholder="end"></label>
      <span class="hint">looped</span>
    </div>
    <div class="frame-edit">
      <div class="preview empty"><div class="pv"></div><div class="yt-cover"></div>
        <svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40"/></svg>
        <span class="pv-empty">preview</span></div>
      <div class="sliders">
        <label>Horizontal<input type="range" data-k="x" min="0" max="1" step="0.005" value="${f.x}"></label>
        <label>Vertical<input type="range" data-k="y" min="0" max="1" step="0.005" value="${f.y}"></label>
        <label>Zoom<input type="range" data-k="z" min="1" max="3" step="0.05" value="${f.z}"></label>
        <span class="hint">Put what should be at the centre of the circle.</span>
      </div>
    </div>`;
  ed.addEventListener("click", (e) => e.stopPropagation());
  const inp = ed.querySelector(".url");
  inp.value = store.get("yt." + w.id, "");
  inp.addEventListener("input", () => {
    store.set("yt." + w.id, inp.value.trim());
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => {
      loadPreview(inp.value.trim());
      preloadWorld();
    }, 600);
  });
  const seg = store.get("seg." + w.id, {});
  ed.querySelectorAll("input.t").forEach((t) => {
    t.value = seg[t.dataset.k] != null ? fmtTime(seg[t.dataset.k]) : "";
    t.addEventListener("change", () => {
      const cur = store.get("seg." + w.id, {});
      const v = parseTime(t.value);
      if (v == null) delete cur[t.dataset.k];
      else cur[t.dataset.k] = v;
      t.value = v == null ? "" : fmtTime(v);
      store.set("seg." + w.id, cur);
      clearTimeout(previewTimer);
      previewTimer = setTimeout(() => {
        loadPreview(inp.value.trim());
        preloadWorld();
      }, 300);
    });
  });
  ed.querySelectorAll("input[type=range]").forEach((r) =>
    r.addEventListener("input", () => {
      const cur = framing(w);
      cur[r.dataset.k] = +r.value;
      store.set("frame." + w.id, { x: cur.x, y: cur.y, z: cur.z });
      layoutPreview();
    }),
  );
  return ed;
}

/* v1: the refuge choice */
function openV1() {
  setRoute("v1");
  setWorldId(store.get("world"));
  show("screen-choose");
  renderWorlds();
  preloadWorld();
}
backTo["screen-choose"] = openLanding;
onLeave["screen-choose"] = () => {
  if (preview) {
    try {
      preview.destroy();
    } catch {}
    preview = null;
  }
};

// for the shared app shell (src/shared/app.js)
Object.assign(T, { renderWorlds, layoutPreview, layoutTiles });

export { openV1 };
