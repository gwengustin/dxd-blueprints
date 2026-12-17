#!/bin/sh
# Background music of the refuges as audio only (much lighter than reading the local videos on a phone):
# public/videos/<id>.mp4|.m4a -> public/audio/<id>.mp3 (git-ignored, as the videos). Long recordings are cut
# to their first 20 minutes (they loop).
cd "$(dirname "$0")/../public" || exit 1
mkdir -p audio
for f in videos/*.mp4 videos/*.m4a; do
  out="audio/$(basename "${f%.*}").mp3"
  [ -s "$out" ] || ffmpeg -nostdin -loglevel error -y -i "$f" -t 1200 -vn -ac 2 -c:a libmp3lame -q:a 5 "$out"
done
