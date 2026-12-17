"""Splits the game's interaction prompt (Pointers/prompt_idle0000.png) into its three pieces, so that its arrow can
move on its own (it bobs up and down under the label, as in the game):
  public/v4/assets/ui/prompt-top.png     the small fleur above the label
  public/v4/assets/ui/prompt-bottom.png  the scrolls under the label
  public/v4/assets/ui/prompt-arrow.png   the arrow, same size and place as prompt-bottom.png (laid over it)
Usage: python tools/make-prompt.py ["<Hollow Knight sprites folder>"]
"""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
SPRITES = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "../../Hollow Knight sprites 1.5.12459")
SRC = os.path.join(SPRITES, "Inventory & UI/Pointers/prompt_idle0000.png")
OUT = os.path.join(HERE, "../public/v4/assets/ui/")

im = np.array(Image.open(SRC).convert("RGBA"))
a = im[..., 3]
# the solid strokes (4-connected): the top fleur's two halves, the bottom scrolls' two halves, the arrow
lab, n = ndimage.label(a > 160)
parts = [np.where(lab == i) for i in range(1, n + 1)]
top_ids = [i + 1 for i, (ys, _) in enumerate(parts) if ys.max() < im.shape[0] * 0.4]
arrow_id = max(range(1, n + 1), key=lambda i: parts[i - 1][0].max())  # the lowest one
# each soft (glow) pixel goes to its nearest stroke
_, (iy, ix) = ndimage.distance_transform_edt(lab == 0, return_indices=True)
owner = lab[iy, ix]


def piece(mask, box):
    out = im.copy()
    out[..., 3] = np.where(mask, a, 0)
    x0, y0, x1, y1 = box
    return Image.fromarray(out[y0:y1, x0:x1])


def bbox(mask, pad=3):
    ys, xs = np.where(mask & (a > 8))
    return (max(0, xs.min() - pad), max(0, ys.min() - pad), min(im.shape[1], xs.max() + pad + 1),
            min(im.shape[0], ys.max() + pad + 1))


top = np.isin(owner, top_ids)
arrow = owner == arrow_id
bottom = ~top & ~arrow
os.makedirs(OUT, exist_ok=True)
piece(top, bbox(top)).save(OUT + "prompt-top.png")
box = bbox(bottom | arrow)  # one box for both: the arrow is laid exactly over the scrolls
piece(bottom, box).save(OUT + "prompt-bottom.png")
piece(arrow, box).save(OUT + "prompt-arrow.png")
print("Wrote prompt-top/bottom/arrow.png into", os.path.normpath(OUT))
