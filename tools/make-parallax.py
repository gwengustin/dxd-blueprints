"""Builds the layers of the parallax scenes (src/parallax.js) from the flat pictures of the Parallax folder.

    python tools/make-parallax.py "<Parallax folder>"

Hot Spring (public/v4/assets/places/hot-spring-parallax/):
- background.jpg  <- Hotspring1.jpeg      (the skulls and their dim falls, far away)
- falls-1…4.jpg   <- waterfalls/waterfall_spa0000…0007.png (the game's frames) over Hotspring1.jpeg: each
  waterfall as a strip of its frames (one loop), where Hotspring1-1.jpeg shows its water. Their boxes are FALLS
  here and `falls.boxes` in src/parallax.js.
- water.png       <- Hotspring2-water.png (the spring, the banks and the bench: the ground layer)
- cave-top.png    <- Hotspring3-v3.png, top rows    (ceiling and left wall, foreground)
- cave-bottom.png <- Hotspring3-v3.png, bottom rows (rocks, foreground)
  The cave frame is cut in two so that its ceiling and its rocks can each keep to their edge of the screen and
  be repeated (mirrored) along the walk.
City of Tears, with Quirrel (public/v4/assets/places/city-parallax/):
- background.jpg  <- city1.jpeg, without its black bands (the city in the rain, far away)
- hall.png        <- city2-2.png (the hall, its bench and Quirrel, no fountain: the ground layer)
- post.png        <- city3.png, cut to the post (a post in front)
- rain-outside.png <- rain/ruin_glow_rain0000…0005.png (the game's frames) as a strip: the rain outside, seen
  through the windows; each frame faded out to a disc (its corners have stray streaks)
- rain-window.png  <- rain/window_rain0000…0008.png as a strip: drops running down the glass, only their light
  pixels (a few frames carry dark bits of window frame)
- rain-glass-mask.png <- hall.png over GLASS_BOX: the pale glass column on the right, painted in the picture
  (not see-through), without its dark bars: the drops are drawn over the hall there, through this mask
Howling Cliffs (public/v4/assets/places/cliffs-parallax/):
- background.jpg  <- clif1.jpeg (the shells in the fog)
- cliff.png       <- clif2.png  (the cliff and its lamp: the ground layer)
Both folders are git-ignored.
"""

import glob
import os
import shutil
import sys

import numpy as np
from PIL import Image, ImageFilter

if len(sys.argv) < 2:
    sys.exit(__doc__)
SRC = sys.argv[1]
PLACES = os.path.join(os.path.dirname(__file__), "../public/v4/assets/places")


def out(scene, name):
    d = os.path.join(PLACES, scene)
    os.makedirs(d, exist_ok=True)
    return os.path.join(d, name)


shutil.copyfile(os.path.join(SRC, "Hotspring1.jpeg"), out("hot-spring-parallax", "background.jpg"))

# the waterfalls of the background, animated with the game's frames (waterfalls/waterfall_spa0000…0007.png: water
# on black, added in "screen" mode). Per fall: its box in pixels of the picture (x, y, w, h, multiples of 8, with
# an unchanged margin around the water) and where its water is (left, right, top = the lip, bottom).
FALLS = [
    ((160, 352, 88, 200), (167, 235, 371, 541)),
    ((296, 376, 136, 248), (305, 419, 393, 614)),
    ((664, 520, 144, 236), (673, 800, 538, 755)),
    ((952, 400, 112, 224), (964, 1050, 416, 611)),
]
FRAME_WATER = (15, 113, 21, 251)  # where the water is in a frame (left, right, lip, end of the streaks)

frames = sorted(glob.glob(os.path.join(SRC, "waterfalls", "waterfall_spa*.png")))
base = Image.open(os.path.join(SRC, "Hotspring1.jpeg")).convert("RGB")
# where the water shows in the painting (Hotspring1-1: bright falls over Hotspring1's dim ones), so that the
# rocks in front of a fall stay in front of its water
lit = np.abs(
    np.asarray(Image.open(os.path.join(SRC, "Hotspring1-1.jpeg")).convert("L"), float) - np.asarray(base.convert("L"), float)
)
shows = Image.fromarray(((lit > 20) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(3))
fl, fr, ft, fb = FRAME_WATER
for i, ((x, y, w, h), (x0, x1, y0, y1)) in enumerate(FALLS):
    still = np.asarray(base.crop((x, y, x + w, y + h)), float) / 255
    mask = (np.asarray(shows.crop((x, y, x + w, y + h)), float) / 255)[..., None]
    mask[:8], mask[-8:], mask[:, :8], mask[:, -8:] = 0, 0, 0, 0  # the margin stays as it is
    sx, sy = (x1 - x0) / (fr - fl), (y1 - y0) / (fb - ft)  # the frame's water stretched over the fall's
    ox, oy = round(x0 - fl * sx) - x, round(y0 - ft * sy) - y
    sheet = []
    for f in range(len(frames)):
        im = Image.open(frames[(f + 2 * i) % len(frames)]).convert("RGB")  # each fall starts on its own frame
        im = im.resize((round(im.width * sx), round(im.height * sy)), Image.LANCZOS)
        water = np.zeros_like(still)
        part = np.asarray(im, float)[max(0, -oy) : h - oy, max(0, -ox) : w - ox] / 255
        water[max(0, oy) : max(0, oy) + part.shape[0], max(0, ox) : max(0, ox) + part.shape[1]] = part
        sheet.append(1 - (1 - still) * (1 - water * mask))
    Image.fromarray((np.hstack(sheet) * 255).round().astype(np.uint8)).save(
        out("hot-spring-parallax", f"falls-{i + 1}.jpg"), quality=92
    )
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


def strip(pattern, keep):
    """The frames side by side, each one's alpha multiplied by keep(rgba array) (0 → 1)."""
    ims = [Image.open(f).convert("RGBA") for f in sorted(glob.glob(os.path.join(SRC, "rain", pattern)))]
    w, h = max(im.width for im in ims), max(im.height for im in ims)  # a pixel more or less from frame to frame
    frames = []
    for im in ims:
        f = np.zeros((h, w, 4))
        f[: im.height, : im.width] = np.asarray(im, float)
        f[..., 3] *= keep(f)
        frames.append(f)
    return Image.fromarray(np.hstack(frames).round().astype(np.uint8))


def disc(f):
    h, w = f.shape[:2]
    y, x = np.mgrid[:h, :w]
    r = np.hypot((x - w / 2) / (w / 2), (y - h / 2) / (h / 2))
    return 1 - np.clip((r - 0.8) / 0.2, 0, 1)  # unchanged inside, gone at the edge of the disc


strip("ruin_glow_rain*.png", disc).save(out("city-parallax", "rain-outside.png"), optimize=True)
strip("window_rain*.png", lambda f: np.clip((f[..., :3].mean(axis=2) - 110) / 60, 0, 1)).save(
    out("city-parallax", "rain-window.png"), optimize=True
)
# the glass column on the right of the hall (x, y, w, h in pixels of hall.png, as glass.over.box in src/parallax.js):
# its pale glass (the bars and the frame are nearly black)
GLASS_BOX = (1170, 100, 100, 465)
gx, gy, gw, gh = GLASS_BOX
hall = np.asarray(Image.open(os.path.join(SRC, "city2-2.png")).convert("RGBA"), float)[gy : gy + gh, gx : gx + gw]
glass = np.clip((hall[..., :3].mean(axis=2) - 28) / 14, 0, 1) * (hall[..., 3] > 100)
mask = Image.fromarray((glass * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
Image.merge("RGBA", (mask, mask, mask, mask)).save(out("city-parallax", "rain-glass-mask.png"), optimize=True)

shutil.copyfile(os.path.join(SRC, "clif1.jpeg"), out("cliffs-parallax", "background.jpg"))
shutil.copyfile(os.path.join(SRC, "clif2.png"), out("cliffs-parallax", "cliff.png"))
print("Parallax layers written to", os.path.normpath(PLACES))
