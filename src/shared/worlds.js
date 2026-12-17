import { store } from "./store.js";

/* ---------- Refuges ---------- */
// video: YouTube id; start / end: looped excerpt (s); focus: point of the video placed at the centre
// of the circle (x = 0: aligned left, 1: aligned right); thumb: video frame shown on the tile; sound: guide sound (ambience.js)
const WORLDS = [
  {
    id: "hks",
    name: "Hollow Knight: Deepnest hot spring",
    video: "Brhhv4O7H7E", // 1:44, looped whole; the knight on the bench, right of centre
    focus: { x: 0.575, y: 0.6 },
    zoom: 1,
    thumb: "maxres1",
    sound: "spring",
  },
  // only in "Create your refuge" → A game (pickOnly), in place of the Hollow Knight cave: Quirrel's bench
  {
    id: "hkc",
    name: "Hollow Knight: City of Tears bench",
    video: "v_s-zg1gLLk", // the recording also used (sound only) by the game page, tools/fetch-videos.sh
    focus: { x: 0.5, y: 0.5 },
    zoom: 1,
    thumb: "maxres1",
    sound: "cave",
    hidden: true,
    pickOnly: true,
  },
  {
    id: "hk",
    name: "Hollow Knight",
    video: "4BcsB4OTXP0",
    start: 0,
    end: 840, // the knight resting on the bench
    focus: { x: 0.705, y: 0.55 },
    zoom: 1,
    thumb: "maxres1",
    sound: "cave",
  },
  {
    id: "lis",
    name: "Life is Strange: Autumn in Arcadia Bay",
    video: "v3RXOl16eYM", // sitting on the bench
    focus: { x: 0.75, y: 0.5 },
    zoom: 1,
    thumb: "maxres1",
    sound: "dusk",
  },
  {
    id: "mc",
    name: "Minecraft: Rainy pond",
    video: "_uPpHMM1RSE",
    start: 9,
    focus: { x: 0.5, y: 0.5 },
    zoom: 1,
    thumb: "maxres1",
    sound: "meadow",
  },
  {
    id: "ow",
    name: "Outer Wilds: Riebeck, Brittle Hollow",
    video: "R-6XroUmtSE",
    focus: { x: 0.5, y: 0.5 },
    zoom: 1,
    thumb: "maxres2",
    sound: "campfire",
  },
  {
    id: "tld",
    name: "The Long Dark: Cabin by the stove",
    video: "PnUW6MYG8vs",
    start: 1,
    focus: { x: 0.5, y: 0.5 },
    zoom: 1,
    thumb: "maxres1",
    sound: "snow",
  },
  {
    id: "fw",
    name: "Firewatch: Lake at sunset",
    video: "du-C9cIhZcA",
    end: 608,
    focus: { x: 0.5, y: 0.5 },
    zoom: 1,
    thumb: "maxres1",
    sound: "forest",
  },
  {
    id: "sn",
    name: "Subnautica: Glowing reef",
    video: "X-013Dz_JVM", // 2 h of reef ambience: the first 10 minutes
    end: 600,
    focus: { x: 0.5, y: 0.5 },
    zoom: 1,
    thumb: "maxres2",
    sound: "reef",
  },
  {
    id: "sk",
    name: "Skyrim: Whiterun aurora",
    video: "MF-WuQBhLOc", // Whiterun at night under the aurora
    start: 2105, // 35:05
    end: 2370, // 39:30
    focus: { x: 0.5, y: 0.5 },
    zoom: 1,
    thumb: "maxres3",
    sound: "aurora",
  },
  // the person's own video: link, excerpt and framing set on the choice screen; default sound (wind)
  {
    id: "yt",
    name: "YouTube link",
    hint: "Paste a link, then frame what sits at the centre of the circle",
    custom: true,
    focus: { x: 0.5, y: 0.5 },
    zoom: 1.1,
    sound: "wind",
  },
  // "Create your refuge": the video of the big circle (stored like the YouTube link: yt.mine, seg.mine,
  // frame.mine); not one of the v1 tiles
  {
    id: "mine",
    name: "Your refuge",
    custom: true,
    hidden: true,
    focus: { x: 0.5, y: 0.5 },
    zoom: 1.1,
    sound: "wind",
  },
];
const CUSTOM = WORLDS.find((w) => w.id === "yt");
if (!WORLDS.some((w) => w.id === store.get("world") && !w.hidden))
  store.set("world", WORLDS[0].id);
// v2: Hollow Knight fully zoomed out → forget a previously saved framing
if (store.get("v", 1) < 2) {
  localStorage.removeItem("breather.frame.hk");
  store.set("v", 2);
}

/* ---------- Three tracks: v1 (prefilled videos), Create your refuge, In game ---------- */
const MINE = WORLDS.find((w) => w.id === "mine");
// photo of each game's place: public/shared/games/<id>.jpg (in the repo, replace a file to change it):
// Gwen's screenshots for Hollow Knight (hkc, hks), a frame of the game's local video otherwise
const gamePhoto = (w) => `./shared/games/${w.id}.jpg`;

export { CUSTOM, MINE, WORLDS, gamePhoto };
