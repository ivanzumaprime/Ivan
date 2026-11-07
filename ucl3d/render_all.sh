#!/bin/bash
# Renders the 31 s piece at 60 fps in 8 segments (re-runnable per segment), then muxes music.
cd "$(dirname "$0")"
N=1860; S=8; STEP=$(( (N + S - 1) / S ))
for k in $(seq 0 $((S-1))); do
  a=$((k*STEP)); b=$(( (k+1)*STEP )); [ $b -gt $N ] && b=$N
  f=seg/seg$k.mp4
  if [ ! -s "$f" ] || [ "$FORCE" == "$k" ]; then node render.js $f 60 $a $b || exit 1; fi
done
(cd seg && ls seg*.mp4 | sort -V | sed "s/^/file '/;s/$/'/" > list.txt)
ffmpeg -y -loglevel error -f concat -safe 0 -i seg/list.txt -c copy video_60fps_noaudio.mp4
ffmpeg -y -loglevel error -i video_60fps_noaudio.mp4 -i music.wav -filter_complex "[1:a]afade=t=in:d=0.03,afade=t=out:st=30.55:d=0.45[a]" -map 0:v -map "[a]" \
  -c:v libx264 -preset slow -crf 19 -maxrate 22M -bufsize 44M -pix_fmt yuv420p -profile:v high -movflags +faststart -c:a aac -b:a 256k -shortest ucl3d_60fps.mp4
ffmpeg -y -loglevel error -i ucl3d_60fps.mp4 -vf scale=720:1280 -c:v libx264 -profile:v main -preset slow -b:v 6M -maxrate 8M -bufsize 16M -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart ucl3d_60fps_mobile.mp4
echo DONE
