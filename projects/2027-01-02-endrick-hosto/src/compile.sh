cd "$(dirname "$0")" && /tmp/three/node_modules/.bin/esbuild lit.js --bundle --minify --outfile=lit.bundle.js --alias:three=/tmp/three/node_modules/three 2>&1 | grep -iE -A6 "error" ; true
