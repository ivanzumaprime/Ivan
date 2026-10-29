#!/bin/bash
# Usage: shorts.sh source.mp4 START1 START2 START3 [out_dir]
# Cuts 15 s clips, reframes them to 9:16 (720x1280, centre crop) and runs effects.sh on each.
# START = timestamp ffmpeg accepts (e.g. 1:23:45 or 5025).
set -e
SRC="$1"; shift
OUT_DIR="${4:-shorts}"
HERE="$(cd "$(dirname "$0")" && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$OUT_DIR"

i=1
for START in "$1" "$2" "$3"; do
  ffmpeg -v error -y -ss "$START" -i "$SRC" -t 15 \
    -vf "scale=-2:1280,crop=720:1280,setsar=1,fps=30" \
    -c:v libx264 -preset fast -crf 18 -c:a aac -b:a 192k "$TMP/raw_$i.mp4"
  "$HERE/effects.sh" "$TMP/raw_$i.mp4" "$OUT_DIR/short_$i.mp4"
  echo "short_$i.mp4 <- $START"
  i=$((i+1))
done
