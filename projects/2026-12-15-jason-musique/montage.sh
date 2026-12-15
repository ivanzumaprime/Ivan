#!/bin/bash
# Clip « Jason » (2026-12-15) : refait la vidéo depuis jason.wav (Drive d'Ivan, non versionné) + a/img1..6.png
set -e
cd "$(dirname "$0")"
TMP="${TMPDIR:-/tmp}/jason_render"; rm -rf "$TMP"; mkdir -p "$TMP"
python3 ../../video/subtitles/ivanzuma/check_glyphs.py captions.json
node ../../.claude/skills/ivanzuma-motion-design/scripts/render.js comp.html "$TMP/fr" --dur 25.65 --workers 4
node ../../video/subtitles/ivanzuma/render.js captions.json "$TMP/subs" 1080 1920 30 25.65
# musique d'Ivan gardée telle quelle (pas de loudnorm) ; -1,2 dB seulement pour que l'AAC ne sature pas (crête -1,4 dBTP)
ffmpeg -v error -y -framerate 30 -i "$TMP/fr/%04d.jpg" -framerate 30 -i "$TMP/subs/sub_%05d.png" -i jason.wav \
  -filter_complex "[0:v][1:v]overlay=0:0:format=auto,format=yuv420p[v];[2:a]volume=-1.2dB,aresample=48000[a]" \
  -map "[v]" -map "[a]" -c:v libx264 -preset slow -crf 18 -profile:v high \
  -color_primaries bt709 -color_trc bt709 -colorspace bt709 -c:a aac -b:a 256k -movflags +faststart jason_v1.mp4
python3 ../../.claude/skills/ivanzuma-motion-design/scripts/qa.py jason_v1.mp4 --expect 25.65
