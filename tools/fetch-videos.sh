#!/bin/bash
# Downloads each game refuge's looped excerpt into public/v1/videos/<refuge id>.mp4 (only v1 plays them) (720p H.264 + AAC,
# audio brought to the same loudness, -23 LUFS, as the videos' own levels differ by more than 20 dB;
# short audio fades at both ends so the loop doesn't click). The files stay local: public/v1/videos/
# is git-ignored, the videos belong to their authors. Needs yt-dlp and ffmpeg on the PATH.
# Usage, from the project root: bash tools/fetch-videos.sh   (existing files are kept)
# Keep the list in step with WORLDS in src/main.js: refuge id, YouTube id, excerpt start and end (s);
# refuges without an end use the first 10 minutes of their excerpt.
set -u
OUT="public/v1/videos"
AUD="public/shared/audio" # the sound-only recordings
DL="$(mktemp -d)"
mkdir -p "$OUT"
while read -r id yt from to; do
  if [ -s "$OUT/$id.mp4" ]; then
    echo "$id: already there"
    continue
  fi
  echo "== $id ($yt, $from-$to s)"
  yt-dlp --no-warnings -q --no-playlist \
    -f "bv*[height<=720][vcodec^=avc1]+ba[ext=m4a]/bv*[height<=720]+ba/b[height<=720]" \
    --download-sections "*$from-$to" --force-keyframes-at-cuts -o "$DL/$id.%(ext)s" -- "$yt" ||
    { echo "$id: download failed"; continue; }
  src=$(ls "$DL/$id".* | head -1)
  len=$((to - from))
  ffmpeg -nostdin -loglevel error -y -i "$src" -t "$len" \
    -c:v libx264 -preset slow -crf 26 -pix_fmt yuv420p -vf "scale=-2:720" \
    -c:a aac -b:a 128k -ar 48000 \
    -af "loudnorm=I=-23:TP=-2:LRA=11,afade=t=in:d=0.5,afade=t=out:st=$((len - 1)):d=1" \
    -movflags +faststart "$OUT/$id.mp4" &&
    echo "$id: $(du -h "$OUT/$id.mp4" | cut -f1)" || echo "$id: encode failed"
done <<'LIST'
hk  4BcsB4OTXP0 0 840
hks Brhhv4O7H7E 0 104
lis v3RXOl16eYM 0 600
mc  _uPpHMM1RSE 9 609
ow  R-6XroUmtSE 0 600
tld PnUW6MYG8vs 1 601
fw  du-C9cIhZcA 0 608
sn  X-013Dz_JVM 0 600
sk  MF-WuQBhLOc 2105 2370
LIST
# Sound only (the game page's parallax places): public/shared/audio/<name>.m4a, the whole recording, at the
# Hot Spring video's loudness (-21 LUFS), same fades. City of Tears (Quirrel's bench) and the Howling Cliffs.
while read -r id yt; do
  mkdir -p "$AUD"
  if [ -s "$AUD/$id.m4a" ] || [ -s "$AUD/$id.mp3" ]; then
    echo "$id: already there"
    continue
  fi
  echo "== $id ($yt, sound only)"
  # (a small video format: the audio-only ones are sometimes refused)
  yt-dlp --no-warnings -q --no-playlist -f "bv*[height<=360]+ba/b" -o "$DL/$id.%(ext)s" -- "$yt" ||
    { echo "$id: download failed"; continue; }
  src=$(ls "$DL/$id".* | head -1)
  len=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$src" | cut -d. -f1)
  ffmpeg -nostdin -loglevel error -y -i "$src" -vn -t "$len" -c:a aac -b:a 128k -ar 48000 \
    -af "loudnorm=I=-21:TP=-2:LRA=11,afade=t=in:d=0.5,afade=t=out:st=$((len - 1)):d=1" \
    -movflags +faststart "$AUD/$id.m4a" &&
    echo "$id: $(du -h "$AUD/$id.m4a" | cut -f1)" || echo "$id: encode failed"
done <<'LIST'
hk-city   v_s-zg1gLLk
hk-cliffs AmxcaboMzbU
LIST
rm -r "$DL"
