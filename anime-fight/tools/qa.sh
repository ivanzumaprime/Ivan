#!/usr/bin/env bash
# Final QA for the rendered film: container/stream facts, full decode, black-frame scan, contact sheet.
# usage: tools/qa.sh out/anime_fight_30s.mp4
set -euo pipefail
F="${1:-out/anime_fight_30s.mp4}"
DIR="$(cd "$(dirname "$0")/.." && pwd)"
echo "== file"; ls -la "$F"
echo "== video stream"
ffprobe -v error -select_streams v:0 -count_frames \
  -show_entries stream=codec_name,profile,width,height,display_aspect_ratio,pix_fmt,r_frame_rate,avg_frame_rate,nb_read_frames,duration,bit_rate \
  -of default=nw=1 "$F"
echo "== container"
ffprobe -v error -show_entries format=duration,size,bit_rate,format_name -of default=nw=1 "$F"
echo "== streams by type (expect a single 'video', no audio)"
ffprobe -v error -show_entries stream=codec_type -of csv=p=0 "$F"
echo "== full decode (errors would be printed below)"
ffmpeg -v error -i "$F" -f null - && echo "decode OK"
echo "== black frame scan (>= 0.1 s of >= 98 % black pixels)"
ffmpeg -hide_banner -i "$F" -vf "blackdetect=d=0.1:pic_th=0.98:pix_th=0.06" -an -f null - 2>&1 | grep blackdetect || echo "none"
echo "== frozen / duplicate scan (>= 1 s without change)"
ffmpeg -hide_banner -i "$F" -vf "freezedetect=n=0.0005:d=1" -an -f null - 2>&1 | grep freezedetect || echo "none"
echo "== contact sheet (one frame every 0.5 s)"
mkdir -p "$DIR/previews"
ffmpeg -y -loglevel error -i "$F" -vf "fps=2,scale=180:-1,tile=12x5:padding=3:color=white" -frames:v 1 -q:v 3 "$DIR/previews/final_sheet.jpg"
echo "$DIR/previews/final_sheet.jpg"
