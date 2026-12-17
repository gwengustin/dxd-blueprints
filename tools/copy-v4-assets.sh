#!/usr/bin/env bash
# Copies the bench refuge's sprites from the local hollow-knight-js folder into public/v4/assets/
# (git-ignored: Hollow Knight © Team Cherry, sprites from hollow-knight-js by TinTinWinata; school project only).
set -e
cd "$(dirname "$0")/.."
SRC="${1:-../hollow-knight-js}/assets/game"
mkdir -p public/v4/assets/hero
cp "$SRC/object/bench.png" public/v4/assets/
cp "$SRC"/hero/idle/*.png "$SRC"/hero/walk/*.png public/v4/assets/hero/
echo "Copied into public/v4/assets/"

AE="${2:-../Hollow Knight sprites 1.5.12459}/Architecture & Environment"
mkdir -p public/v4/assets/places
cp "$SRC"/hero/jump/*.png public/v4/assets/hero/
mkdir -p public/v4/assets/ui
cp "${2:-../Hollow Knight sprites 1.5.12459}/Inventory & UI/Pointers/main_menu_pointer_anim0010.png" public/v4/assets/ui/pointer.png
FL="${2:-../Hollow Knight sprites 1.5.12459}/Inventory & UI/Fleurs"
cp "$FL/Warning_Fleur0008.png" public/v4/assets/ui/fleur-top.png
cp "$FL/bottom_fleur0008.png" public/v4/assets/ui/fleur-bottom.png
cp "$FL/credits fleur.png" public/v4/assets/ui/fleur-line.png
# the interaction prompt, split so that its arrow can bob on its own
python tools/make-prompt.py "${2:-../Hollow Knight sprites 1.5.12459}"
# parallax: the signpost in the middle of the settings spot, on the left before the exit
cp "$AE/Signs/sign_post_03_bits_0000_a.png" public/v4/assets/places/sign-post.png
