"""Builds the layers of the parallax scenes (src/parallax.js) from the flat pictures of the Parallax folder.

    python tools/make-parallax.py "<Parallax folder>"

Hot Spring (public/bench/places/hot-spring-parallax/):
- background.jpg  <- Hotspring1-1.jpeg    (the skulls and their falls, far away)
- falls-1…4.jpg   <- Hotspring1-1.jpeg and Hotspring1-2.jpeg: each waterfall as a strip of FRAMES frames (one
  loop): its water flows down and its spray blends from one picture to the other. Their boxes are FALLS here
  and `falls.boxes` in src/parallax.js.
- water.png       <- Hotspring2-water.png (the spring, the banks and the bench: the ground layer)
- cave-top.png    <- Hotspring3-v3.png, top rows    (ceiling and left wall, foreground)
- cave-bottom.png <- Hotspring3-v3.png, bottom rows (rocks, foreground)
  The cave frame is cut in two so that its ceiling and its rocks can each keep to their edge of the screen and
  be repeated (mirrored) along the walk.
City of Tears, with Quirrel (public/bench/places/city-parallax/):
- background.jpg  <- city1.jpeg, without its black bands (the city in the rain, far away)
- hall.png        <- city2-2.png (the hall, its bench and Quirrel, no fountain: the ground layer)
- post.png        <- city3.png, cut to the post (a post in front)
Howling Cliffs (public/bench/places/cliffs-parallax/):
- background.jpg  <- clif1.jpeg (the shells in the fog)
- cliff.png       <- clif2.png  (the cliff and its lamp: the ground layer)
Both folders are git-ignored.
"""

import os
import shutil
import sys

import numpy as np
from PIL import Image

if len(sys.argv) < 2:
    sys.exit(__doc__)
SRC = sys.argv[1]
PLACES = os.path.join(os.path.dirname(__file__), "../public/bench/places")


def out(scene, name):
    d = os.path.join(PLACES, scene)
    os.makedirs(d, exist_ok=True)
    return os.path.join(d, name)


shutil.copyfile(os.path.join(SRC, "Hotspring1-1.jpeg"), out("hot-spring-parallax", "background.jpg"))

# the waterfalls of the background, animated. Boxes in pixels of the picture (x, y, w, h, multiples of 8, with
# an unchanged margin around the water); lip = rows of spray at the top
FALLS = [(160, 352, 88, 200, 20), (296, 376, 136, 248, 22), (664, 520, 144, 236, 22), (952, 400, 112, 224, 22)]
FRAMES, PERIOD_PX = 16, 96  # one loop: the water goes down PERIOD_PX pixels in FRAMES frames


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


fa = np.asarray(Image.open(os.path.join(SRC, "Hotspring1-1.jpeg")).convert("RGB"), float)
fb = np.asarray(Image.open(os.path.join(SRC, "Hotspring1-2.jpeg")).convert("RGB"), float)
for i, (x, y, w, h, lip) in enumerate(FALLS):
    a, b = fa[y : y + h, x : x + w], fb[y : y + h, x : x + w]
    m8 = 8  # margin left as it is
    top = m8 + 8 + lip  # first row of water below the spray
    # the water's brightness changes from top to bottom (the mist): it stays in place, only the streaks move
    row = a[:, m8:-m8].mean(1, keepdims=True) + 1
    detail = a / row
    # a seamless period of streaks: the strip blended with itself half a period further, so that it loops
    src = detail[top : top + PERIOD_PX]
    half = np.roll(src, PERIOD_PX // 2, axis=0)
    k = (1 - np.abs(2 * (np.arange(PERIOD_PX) + 0.5) / PERIOD_PX - 1))[:, None, None]
    loop = src * k + half * (1 - k)
    # where the water moves: inside the margin, from below the spray, less towards the bottom (the mist)
    ys, xs = np.arange(h)[:, None], np.arange(w)[None, :]
    mask = (
        smoothstep(m8, m8 + 4, xs) * smoothstep(m8, m8 + 4, w - 1 - xs)
        * smoothstep(top - 10, top + 6, ys) * (1 - 0.7 * smoothstep(h * 0.55, h - m8, ys)) * (ys < h - m8)
    )[..., None]
    sheet = np.zeros((h, w * FRAMES, 3))
    for f in range(FRAMES):
        shift = f * PERIOD_PX / FRAMES
        idx = np.floor((ys[:, 0] - top - shift) % PERIOD_PX).astype(int)
        moving = loop[idx] * row
        mix = 0.5 - 0.5 * np.cos(2 * np.pi * f / FRAMES)  # the spray: one picture → the other → back
        still = a * (1 - mix) + b * mix
        sheet[:, f * w : (f + 1) * w] = still * (1 - mask) + moving * mask
    Image.fromarray(np.clip(sheet, 0, 255).astype(np.uint8)).save(out("hot-spring-parallax", f"falls-{i + 1}.jpg"), quality=92)
shutil.copyfile(os.path.join(SRC, "Hotspring2-water.png"), out("hot-spring-parallax", "water.png"))
cave = Image.open(os.path.join(SRC, "Hotspring3-v3.png")).convert("RGBA")
w, h = cave.size
# rows as a share of the picture's height: the ceiling ends above 0.61, the rocks start below 0.75
cave.crop((0, 0, w, round(h * 0.61))).save(out("hot-spring-parallax", "cave-top.png"), optimize=True)
cave.crop((0, round(h * 0.75), w, h)).save(out("hot-spring-parallax", "cave-bottom.png"), optimize=True)

bg = Image.open(os.path.join(SRC, "city1.jpeg")).convert("RGB")
bg.crop((0, 60, bg.width, 759)).save(out("city-parallax", "background.jpg"), quality=92)  # black bands out
shutil.copyfile(os.path.join(SRC, "city2-2.png"), out("city-parallax", "hall.png"))
post = Image.open(os.path.join(SRC, "city3.png")).convert("RGBA")
x0, y0, x1, y1 = post.getchannel("A").point(lambda a: 255 if a > 20 else 0).getbbox()
post.crop((x0 - 4, y0 - 4, x1 + 4, y1 + 4)).save(out("city-parallax", "post.png"), optimize=True)

shutil.copyfile(os.path.join(SRC, "clif1.jpeg"), out("cliffs-parallax", "background.jpg"))
shutil.copyfile(os.path.join(SRC, "clif2.png"), out("cliffs-parallax", "cliff.png"))
print("Parallax layers written to", os.path.normpath(PLACES))
