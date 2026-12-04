#!/bin/bash
# Incruste les sous-titres Ivanzuma sur un montage.
# Usage : burn.sh montage.mp4 captions.json sortie.mp4
set -e
IN="$1"; CAP="$2"; OUT="$3"
HERE="$(cd "$(dirname "$0")" && pwd)"
read W H < <(ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of csv=p=0 "$IN" | tr ',' ' ')
DUR=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$IN")
FRAMES="$(mktemp -d)"; trap 'rm -rf "$FRAMES"' EXIT

python3 "$HERE/check_glyphs.py" "$CAP" || { echo "Sous-titres : caractère manquant, export arrêté"; exit 1; }
node "$HERE/render.js" "$CAP" "$FRAMES" "$W" "$H" 30 "$DUR"

ffmpeg -v error -y -i "$IN" -framerate 30 -i "$FRAMES/sub_%05d.png" \
  -filter_complex "[0:v][1:v]overlay=0:0:format=auto:eof_action=pass,format=yuv420p[v]" \
  -map "[v]" -map 0:a? -c:v libx264 -preset slow -crf 19 -c:a copy -movflags +faststart "$OUT"
