#!/bin/bash
# Test complet du skill : assets factices → rendu de la démo → assemblage avec son → QA mesurée → planches.
# Usage : bash scripts/selftest.sh   (depuis n'importe où ; sorties dans /tmp/ivz-motion-selftest)
set -e
SK="$(cd "$(dirname "$0")/.." && pwd)"
OUT=/tmp/ivz-motion-selftest; mkdir -p "$OUT"
cd "$SK/examples/demo"
echo "1/6 lib/motion.js (tests unitaires)"
node "$SK/scripts/unit-test.js"
echo "2/6 visuels de test"
python3 make-assets.py
echo "3/6 rendu de la démo (12 s, 360 images)"
node "$SK/scripts/render.js" comp.html "$OUT/frames" --dur 12 --cam fr/%04d.jpg --workers 4
echo "4/6 assemblage (voix = silence + bourdonnement de test, bruitages d'insert du dépôt si présents)"
ffmpeg -v error -y -f lavfi -i "sine=frequency=180:duration=12" -f lavfi -i "anoisesrc=d=12:a=0.02" -filter_complex "[0][1]amix=inputs=2,volume=0.6" "$OUT/voice.wav"
SFX="$SK/../../../assets/sfx/insert"
if [ -f "$SFX/insert_01.m4a" ]; then
  printf '[{"file":"%s/insert_01.m4a","t":1.3},{"file":"%s/insert_02.m4a","t":4.7},{"file":"%s/insert_03.m4a","t":6.5}]' "$SFX" "$SFX" "$SFX" > "$OUT/sfx.json"
  python3 "$SK/scripts/assemble.py" --frames "$OUT/frames/%04d.jpg" --audio "$OUT/voice.wav" --sfx "$OUT/sfx.json" --out "$OUT/demo.mp4"
else
  python3 "$SK/scripts/assemble.py" --frames "$OUT/frames/%04d.jpg" --audio "$OUT/voice.wav" --out "$OUT/demo.mp4"
fi
echo "5/6 QA mesurée"
python3 "$SK/scripts/qa.py" "$OUT/demo.mp4" --expect 12
echo "6/6 planches (toutes les 0,5 s + format téléphone)"
python3 "$SK/scripts/sheet.py" "$OUT/demo.mp4" "$OUT/sheet.jpg" --every 0.5 --cols 8 --w 180
python3 "$SK/scripts/sheet.py" "$OUT/demo.mp4" "$OUT/phone.jpg" --at 1.8,3.9,5.8,7.8,9.6,11.6 --w 360
echo "SELFTEST OK → $OUT (demo.mp4, sheet.jpg, phone.jpg)"
