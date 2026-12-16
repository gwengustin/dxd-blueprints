"""Builds the layers of the parallax scenes (src/parallax.js) from the flat pictures of the Parallax folder.

    python tools/make-parallax.py "<Parallax folder>"

Hot Spring (public/bench/places/hot-spring-parallax/):
- background.jpg  <- Hotspring1.jpeg      (the skulls and their falls, far away)
- water.png       <- Hotspring2-water.png (the spring, the banks and the bench: the ground layer)
- cave-top.png    <- Hotspring3-v3.png, top rows    (ceiling and left wall, foreground)
- cave-bottom.png <- Hotspring3-v3.png, bottom rows (rocks, foreground)
  The cave frame is cut in two so that its ceiling and its rocks can each keep to their edge of the screen and
  be repeated (mirrored) along the walk.
City of Tears, with Quirrel (public/bench/places/city-parallax/):
- background.jpg  <- city1.jpeg, without its black bands (the city in the rain, far away)
- hall.png        <- city2.png  (the hall, its bench and Quirrel: the ground layer)
- post.png        <- city3.png, cut to the post (a post in front)
Howling Cliffs (public/bench/places/cliffs-parallax/):
- background.jpg  <- clif1.jpeg (the shells in the fog)
- cliff.png       <- clif2.png  (the cliff and its lamp: the ground layer)
Both folders are git-ignored.
"""

import os
import shutil
import sys

from PIL import Image

if len(sys.argv) < 2:
    sys.exit(__doc__)
SRC = sys.argv[1]
PLACES = os.path.join(os.path.dirname(__file__), "../public/bench/places")


def out(scene, name):
    d = os.path.join(PLACES, scene)
    os.makedirs(d, exist_ok=True)
    return os.path.join(d, name)


shutil.copyfile(os.path.join(SRC, "Hotspring1.jpeg"), out("hot-spring-parallax", "background.jpg"))
shutil.copyfile(os.path.join(SRC, "Hotspring2-water.png"), out("hot-spring-parallax", "water.png"))
cave = Image.open(os.path.join(SRC, "Hotspring3-v3.png")).convert("RGBA")
w, h = cave.size
# rows as a share of the picture's height: the ceiling ends above 0.61, the rocks start below 0.75
cave.crop((0, 0, w, round(h * 0.61))).save(out("hot-spring-parallax", "cave-top.png"), optimize=True)
cave.crop((0, round(h * 0.75), w, h)).save(out("hot-spring-parallax", "cave-bottom.png"), optimize=True)

bg = Image.open(os.path.join(SRC, "city1.jpeg")).convert("RGB")
bg.crop((0, 60, bg.width, 759)).save(out("city-parallax", "background.jpg"), quality=92)  # black bands out
shutil.copyfile(os.path.join(SRC, "city2.png"), out("city-parallax", "hall.png"))
post = Image.open(os.path.join(SRC, "city3.png")).convert("RGBA")
x0, y0, x1, y1 = post.getchannel("A").point(lambda a: 255 if a > 20 else 0).getbbox()
post.crop((x0 - 4, y0 - 4, x1 + 4, y1 + 4)).save(out("city-parallax", "post.png"), optimize=True)

shutil.copyfile(os.path.join(SRC, "clif1.jpeg"), out("cliffs-parallax", "background.jpg"))
shutil.copyfile(os.path.join(SRC, "clif2.png"), out("cliffs-parallax", "cliff.png"))
print("Parallax layers written to", os.path.normpath(PLACES))
