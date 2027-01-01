#!/bin/bash
# Rendus 3D de la V3 → b3/<scène>/%04d.webp, en 4 files à lancer en parallèle (≈ 1 min) : for k in 1 2 3 4; do bash src/rendu3d.sh $k & done; wait
cd "$(dirname "$0")/.."; export W=1
J2='{"an":2027,"x":950,"y":30,"e":0.68,"tf":83.74,"dt":0.042,"d":0.2,"n":11,"entoure":[84.28,0.34,31]}'
r(){ node src/rendu3d.js "$@" 2>&1 | tail -2; }
case $1 in
1) r ouverture b3/ouv 0 60 1 0;;
2) r ouverture b3/ouv 61 127 1 0;;
3) r dixhuit b3/dix 406 487 1 0; r calendrier b3/cal27 2508 2570 1 0 "$J2";;
4) r calendrier b3/cal27 2571 2634 1 0 "$J2"; r fin b3/fin 2637 2683 1 0;;
5) r drapeau b3/drap 924 985 1 0; r etoiles b3/eto 934 985 1 0;; # inchangés depuis la V1
esac
echo "FILE $1 FINIE"
