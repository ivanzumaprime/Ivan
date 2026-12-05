#!/bin/bash
# ⚠️ NE PLUS UTILISER sur les montages Ivanzuma : Ivan a interdit cet « éclairage » (règle du 2026-12-06 dans CLAUDE.md).
# Usage: effects.sh input.mp4 output.mp4
# Color grade + motion-design overlay (motion/overlay.html, rendered frame by frame).
set -e
IN="$1"; OUT="$2"
HERE="$(cd "$(dirname "$0")" && pwd)"
DUR=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$IN")
FRAMES="$(mktemp -d)"
trap 'rm -rf "$FRAMES"' EXIT

node "$HERE/motion/render.js" "$FRAMES" 30 "$DUR"

GRADE="eq=contrast=1.07:saturation=1.12:gamma=1.01,\
curves=master='0/0.02 0.25/0.24 0.75/0.78 1/0.98',\
colorbalance=rs=-0.03:bs=0.04:rh=0.04:bh=-0.03,\
unsharp=5:5:0.6:5:5:0,\
vignette=angle=PI/5.5,\
noise=alls=4:allf=t"
FADES="fade=t=in:st=0:d=0.25,fade=t=out:st=$(echo "$DUR-0.45"|bc):d=0.45,format=yuv420p"

ffmpeg -v error -y -i "$IN" -framerate 30 -i "$FRAMES/ov_%04d.png" \
  -filter_complex "[0:v]$GRADE[g];[g][1:v]overlay=0:0:format=auto:shortest=0:eof_action=pass,$FADES[v]" \
  -map "[v]" -map 0:a \
  -af "loudnorm=I=-14:TP=-1.5:LRA=11,afade=t=out:st=$(echo "$DUR-0.6"|bc):d=0.6,aresample=44100" \
  -c:v libx264 -preset slow -crf 20 -profile:v high -c:a aac -b:a 192k -movflags +faststart "$OUT"
