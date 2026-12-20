# Virtual refuge – project instructions

## Languages

- Everything is in **English**: UI text, code comments, README, CLAUDE.md and commit messages.

## Documentation

- Update the README in the same commit as the change it documents (no separate docs commits).

## Git

- `main` holds only the project init for now; all work goes on `dev`.
- Remote: https://github.com/gwengustin/dxd-blueprints
- This repository is v2 only (since 20.12); v4 (Hollow Knight) lives in https://github.com/gwengustin/dxd-blueprints-hk.
- Conventional commit messages (`feat:`, `fix:`, `refactor:`, `chore:`…), small focused commits, each one working.
- Ask before pushing.

## Feedback

- Positive feedback only: progress (refuge, music) never goes back down. If calm drops, only the guide
  (circle, ball, cue, guide sound) becomes more present again; nothing is taken away.

## Sound design (`src/shared/ambience.js`)

- Original generated sounds only: never music from the games.
- No bells, no pitch changes, no sharp attacks (felt as an "alarm" / stressful in the 13.12 test).
- Each refuge has its own preset that blends with its video's sound: low soft pad + wind / fire textures.
- No foliage / rustling textures (unpleasant) and no breath-noise or detuned "wave" swells (Hollow Knight, 13.12 test).
- Sounds never arrive all at once: the guide sound fades in at the start, the video's music rises slowly.
- The default sound (custom video) is a soft wind.
- A preset can be a blueprint-sound Layers Scene (`scene`, files in `src/shared/sounds/`): its `breath` mappings follow
  the guide, not SimData. Only made tones / built-in tones (no sound files), no pitch mappings.
- Keep presets at about the same loudness (K-weighted); adjust `level` when a preset changes.

## Refuges (`WORLDS` in `src/shared/worlds.js`)

- Each refuge is a YouTube video with an optional looped excerpt (`start` / `end`), a framing (`focus`, `zoom`),
  a tile image (`thumb`: an auto-generated frame such as `maxres1`, not the uploader's thumbnail) and a `sound` preset.
- The custom YouTube video option stays at the bottom of the tile list.
- Local copies of the game videos live in `public/v1/videos/` (git-ignored, never committed: the videos belong
  to their authors). Changing an excerpt means updating `tools/fetch-videos.sh` too.

## Guide companions (`src/shared/companion.js`)

- Brightness, vibration, the flashlight and the Glyph lights are part of the guide: they fade with it as calm settles and come back with it.
- Off by default, switched on in the settings (except the Glyph lights: on by default, strips around the camera); no strong or sharp vibrations.

## Running

- `npm run dev` → http://localhost:5180 (SimData WebSocket on port 8081, its interface uses 5173).
- Android: `npm run android` (Capacitor, debug builds only for now).
