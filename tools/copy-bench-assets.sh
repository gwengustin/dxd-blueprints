#!/usr/bin/env bash
# Copies the bench refuge's sprites and music from the local hollow-knight-js folder into public/v4/bench/
# (git-ignored: Hollow Knight © Team Cherry, sprites from hollow-knight-js by TinTinWinata; school project only).
set -e
cd "$(dirname "$0")/.."
SRC="${1:-../hollow-knight-js}/assets/game"
mkdir -p public/v4/bench/hero
cp "$SRC/object/bench.png" "$SRC/audio/home.mp3" public/v4/bench/
cp "$SRC"/hero/idle/*.png "$SRC"/hero/walk/*.png public/v4/bench/hero/
echo "Copied into public/v4/bench/"

# Hot Spring place: a few pieces from the "Hollow Knight sprites" dump (loose montage, see PLACES in src/game.js)
HS="${2:-../Hollow Knight sprites 1.5.12459}/Architecture & Environment/Hot Spring"
D=public/v4/bench/places/hot-spring
mkdir -p "$D"
cp "$HS/hot_spring_layers_0006_Layer-37.png" "$D/glow.png"
cp "$HS/hot_spring_layers_0025_Layer-14.png" "$D/ground-far.png"
cp "$HS/hot_spring_layers_0028_Layer-11.png" "$D/ground-mid.png"
cp "$HS/hot_spring_layers_0034_Layer-1-copy.png" "$D/shell.png"
cp "$HS/hot_spring_layers_0006_01-copy-86.png" "$D/rock.png"
cp "$HS/hot_spring_layers_0066_01-copy-47.png" "$D/roots.png"
cp "$HS/hot_spring_layers_0030_Layer-9.png" "$D/water.png"
cp "$HS/hot_spring_layers_0032_Color-Balance-1-copy-3.png" "$D/spring-glow.png"
cp "$HS/hot_spring_layers_0033_water_glow.png" "$D/water-line.png"
cp "$HS/hot_spring_layers_0002_Color-Balance-1-copy-4.png" "$D/rocks-a.png"
cp "$HS/hot_spring_layers_0008_Color-Balance-1-copy-9.png" "$D/rocks-b.png"
cp "$HS/hot_spring_layers_0018_Layer-20.png" "$D/rocks-c.png"
cp "$HS/hot_spring_layers_0020_Layer-21.png" "$D/rocks-d.png"
cp "$HS/hot_spring_layers_0016_Layer-18.png" "$D/rocks-e.png"
echo "Copied Hot Spring pieces into $D"
for n in 35 36 37 38 39 40; do cp "$HS"/hot_spring_layers_00${n}_*.png "$D/head-$n.png"; done
cp "$HS/hot_spring_layers_0029_Layer-10.png" "$D/water-mist.png"
AE="${2:-../Hollow Knight sprites 1.5.12459}/Architecture & Environment"
for f in roof_FG_rock_07_0003_03 roof_FG_rock_07_0004_02 roof_FG_rock_07_0005_01 roof_FG_rock_08_0000_06 roof_FG_rock_08_0001_05 roof_FG_rock_08_0002_04 roof_FG_rock_08_0005_01 roof_FG_rock_09_0000_02 roof_FG_rock_09_0001_01; do cp "$AE/$f.png" "$D/"; done
cp "$SRC"/hero/jump/*.png public/v4/bench/hero/
mkdir -p public/v4/bench/ui
cp "${2:-../Hollow Knight sprites 1.5.12459}/Inventory & UI/Pointers/main_menu_pointer_anim0010.png" public/v4/bench/ui/pointer.png
FL="${2:-../Hollow Knight sprites 1.5.12459}/Inventory & UI/Fleurs"
cp "$FL/Warning_Fleur0008.png" public/v4/bench/ui/fleur-top.png
cp "$FL/bottom_fleur0008.png" public/v4/bench/ui/fleur-bottom.png
cp "$FL/credits fleur.png" public/v4/bench/ui/fleur-line.png
# the interaction prompt, split so that its arrow can bob on its own
python tools/make-prompt.py "${2:-../Hollow Knight sprites 1.5.12459}"
# parallax: the signpost in the middle of the settings spot, on the left before the exit
cp "$AE/Signs/sign_post_03_bits_0000_a.png" public/v4/bench/places/sign-post.png
