# compile les scènes 3D puis rend toutes les séquences (≈ 6 min) → b3/<scène>/%04d.webp
# à installer avant : mkdir -p /tmp/three && cd /tmp/three && npm i three@0.170 esbuild ; mkdir -p /tmp/fonts && cd /tmp/fonts && npm i @fontsource/m-plus-rounded-1c world-atlas
cd "$(dirname "$0")/.."; [ -f a/ballons.js ] || python3 ../../tools/ballons.py /tmp/fonts/node_modules/@fontsource/m-plus-rounded-1c/files/m-plus-rounded-1c-latin-900-normal.woff2 a/ballons.js 0 1 2 5 6 7 8 9 etoile
(cd src && /tmp/three/node_modules/.bin/esbuild ballons3d.js --bundle --minify --outfile=ballons3d.bundle.js --alias:three=/tmp/three/node_modules/three 2>&1 | grep -iE "error|warn")
[ "$1" = compile ] && exit 0; R="node src/rendu3d.js"
$R dixhuit b3/dix 410 482 1.25 0; $R fin b3/fin 2644 2690 1.25 0; $R etoiles b3/eto 925 987 1 0; $R seize b3/sei 1932 2024 1 0; $R mille b3/mil 2016 2070 1 0
$R ouverture b3/ouvd 78 130 1.15 1; $R ouverture b3/ouv 0 126 1.15 0
