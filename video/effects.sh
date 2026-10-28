#!/bin/bash
# Usage: build.sh input.mp4 output.mp4
IN="$1"; OUT="$2"
CUTS="1.66 4.79 5.89 6.52 7.39"
DUR=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$IN")
P=""; F=""
for c in $CUTS; do
  P="$P+0.075*gte(t,$c)*exp(-(t-$c)*9)"      # punch-in zoom on each cut
  F="$F+0.09*gte(t,$c)*exp(-(t-$c)*22)"      # short exposure flash on each cut
done
Z="(1$P+0.05*clip((t-7.39)/($DUR-7.39),0,1))" # + slow push-in on the final reveal
VF="scale=w='2*trunc(720*$Z/2+0.5)':h='2*trunc(1280*$Z/2+0.5)':eval=frame:flags=lanczos,\
crop=720:1280:(iw-720)/2:(ih-1280)/2,\
eq=eval=frame:contrast=1.07:saturation=1.12:gamma=1.01:brightness='0$F',\
curves=master='0/0.02 0.25/0.24 0.75/0.78 1/0.98',\
colorbalance=rs=-0.03:bs=0.04:rh=0.04:bh=-0.03,\
unsharp=5:5:0.6:5:5:0,\
vignette=angle=PI/5.5,\
noise=alls=4:allf=t,\
fade=t=in:st=0:d=0.25,fade=t=out:st=$(echo "$DUR-0.45"|bc):d=0.45,format=yuv420p"
AF="loudnorm=I=-14:TP=-1.5:LRA=11,afade=t=out:st=$(echo "$DUR-0.6"|bc):d=0.6,aresample=44100"
ffmpeg -v error -y -i "$IN" -vf "$VF" -af "$AF" -c:v libx264 -preset slow -crf 20 -profile:v high -c:a aac -b:a 192k -movflags +faststart "$OUT"
