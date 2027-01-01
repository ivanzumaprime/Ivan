#!/bin/bash
# Tous les rendus 3D → b3/<scène>/%04d.webp, en 4 files à lancer en parallèle (≈ 4 min) : for k in 1 2 3 4; do bash src/rendu3d.sh $k & done; wait
cd "$(dirname "$0")/.."; export W=1
J1='{"an":2026,"x":886,"y":44,"chute":8.44,"tf":10.72,"dt":0.055,"d":0.24,"n":6}'; J2='{"an":2027,"x":890,"y":44,"tf":83.74,"dt":0.042,"d":0.2,"n":11,"entoure":[84.28,0.34,31]}'
r(){ node src/rendu3d.js "$@" 2>&1 | tail -2; }
case $1 in
1) r ouverture b3/ouv 0 127 1 0; r ouverture b3/ouv_dev 78 136 1 1; r dixhuit b3/dix 406 487 1 0; r globe b3/globe 471 541 1 1; r fin b3/fin 2637 2683 1 0;;
2) r calendrier b3/cal 253 388 1 0 "$J1"; r calendrier b3/cal27 2508 2634 1 0 "$J2"; r toque b3/toque 360 388 1 1; r coupe b3/coupe 2108 2133 1 1;;
3) r emploi b3/edt 608 652 1 1; r maillot b3/mai 1020 1160 1 0; r drapeau b3/drap 924 985 1 0; r etoiles b3/eto 934 985 1 0;;
4) r jongle b3/jongle 758 846 1 0; r ecusson b3/ecu 1279 1364 1 1; r semaines b3/sem 1484 1628 1 1; r sons b3/sonsA 1784 1831 1 0; r sons b3/sonsB 1784 1831 1 1; r seize b3/seize 1942 2012 1 1; r oreilles b3/oreilles 1985 2012 1 1; r mille b3/mille 2031 2063 1 1;;
esac
echo "FILE $1 FINIE"
