#!/bin/sh
# Background music of the refuges as audio only (much lighter than reading the local videos on a phone), for
# Create your refuge (v2) and In game parallax (v4): public/v1/videos/<id>.mp4 and the sound-only recordings
# public/shared/audio/<id>.m4a -> public/shared/audio/<id>.mp3 (git-ignored, as the videos).
# Long recordings are cut to their first 20 minutes (they loop). Needs ffmpeg. Existing files are kept.
cd "$(dirname "$0")/../public" || exit 1
mkdir -p shared/audio
for f in v1/videos/*.mp4 shared/audio/*.m4a; do
  [ "$(basename "$f")" = hk.mp4 ] && continue # the Hollow Knight cave: v1 only (v2 has City of Tears, v4 the Hot Spring sound)
  out="shared/audio/$(basename "${f%.*}").mp3"
  [ -s "$out" ] || ffmpeg -nostdin -loglevel error -y -i "$f" -t 1200 -vn -ac 2 -c:a libmp3lame -q:a 5 "$out"
done
