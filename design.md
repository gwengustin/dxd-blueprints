# Design rules — refuge page (game.html)

Rules for the Hollow Knight refuge page, gathered from Gwen's feedback (Dec 2026).
Read this before changing `game.html`, `src/v4/game.js` or `src/v4/game.css`. Other pages are not covered yet.

## Assets
- Only the game's own assets that Gwen has (sprite dump, her videos, her `sit.png`). Credit Team Cherry and TinTinWinata.
- Never draw new pictures of the Knight, never rebuild a game room piece by piece, never download music.
- Montages (e.g. the parallax places, `tools/make-parallax.py`) are free arrangements of existing pieces, not copies of a real room.

## Look
- Font: Trajan stack; texts in English; white with a soft dark shadow.
- Arrows: the game's pointer image (`bench/ui/pointer.png`) for walking; plain arrows ‹ › on the game choice.
- Place texts ("This is where…"): big (1.25–2 rem), ornaments above/below, centred at 2/3 of the height from the bottom; they fade in slowly and fade out fast with distance.
- The bench text does not come back once the bench screen has been closed.
- Mouse hover: every clickable text and arrow glows (white glow); nothing changes on touch screens.
- No version number on screen.

## Character and actions
- The character is always centred (the camera stops at the video's edges), slightly smaller than the game's scale (HERO_H 0.17).
- The action ("Guided breathing", "Configure", "Get up", "Jump") floats above the character's head; the whole word and the character can be tapped.
- "Face it" / "Settings" labels sit right above their arrows, only at the fountain and only when not moving; "Settings" is hidden at the bench.
- Showing or hiding an action must never move the arrows.
- Arrows hide while a panel is open, in a crisis, and once the character is in the air.

## Flow
- First visit: only the right arrow blinks (stops when the bench text appears); an invisible wall just past the bench; no "Guided breathing"; the bench screen ("Settings": refuge, symptoms in order with their place, warning right above Save) must be saved.
- After Save: stay at the bench, the left arrow blinks.
- Left wall: stops only the very first time (lift and press again), then walking left leads straight on.
- Transitions are continuous: the character keeps walking at the same height; only short blacks, no cuts or reloads without a fade.
- Dizziness: corridor → short black → cliff; the person walks to the edge and presses Jump; then the picture freezes with the exercise text and "Back to the refuge", which lands in the fountain in breathing mode paced on the heart rate.
- "Save as refuge" makes the app open directly in that place; Reset (top right, tap twice) goes back to the first launch.

## Feedback and breathing
- Positive feedback only: light and music grow as calm comes, never punish.
- Guide: lozenge on the circle, 4 s in / 6 s out (or heart-rate paced after an exercise, 40 % inhale).
- No bells or pitch changes in the guide sound.

## Symptom places (Settings)
- Each chosen symptom shows its place as a small picture + name. Tapping it opens a full-screen carousel of that symptom's places (swipe or arrows, dots), then "Choose" goes back to the list. "None" is the last slide.
- Pictures come only from the zone analysis (public/v4/assets/zones). For now every dizziness place leads to the cliff fall exercise.
- Settings lists 9 symptoms (all of the analysis except fear of dying / losing control). The Refuge row uses the same carousel with the analysis refuges; a refuge that has no playable room yet shows "Not playable yet" and can't be chosen.

## Design system — Create your refuge (index.html, Gwen 17.12)
- Shapes are round, like the breathing circle: circles for choices (refuge choice), pills for buttons.
- **Pill buttons have two cuts in their outline**, like the gaps between the circle's arcs: one in the top edge
  near the left (18–30 % of the width), one in the bottom edge near the right (70–82 %). The outline is drawn by
  `::before` with `--line` as its colour and a mask (src/shared/style.css). Applies to `.primary`, the session's
  end button, "Face my symptoms", the Refuge chip and the particle chips; a new pill button gets the same rule.
- Texts in English, white, light weight; the UI sits apart from the visual: settings at the top, symptoms at the
  bottom, only "Start breathing" in the circle.
