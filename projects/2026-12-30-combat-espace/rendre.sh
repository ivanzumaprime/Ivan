#!/bin/bash
# rendre.sh — recalcule TOUTE l'image depuis le code : compilation, personnages, décor, énergie, assemblage.
#
#   ./rendre.sh [largeur] [sortie.png]        ex. ./rendre.sh 1080 combat.png   |   ./rendre.sh 2160 combat_4k.png
#
# Aucune image en entrée : tout est calculé (formes 3D par distances, bruit, tracés). Format 9:16.
# Variables : COUCHES=dossier  garde les couches intermédiaires (par défaut : dossier temporaire effacé à la fin)
#             REPRISE=1        réutilise les couches de COUCHES déjà à la bonne largeur (réglages rapides)
#             SS=2             suréchantillonnage des personnages
#             RAPIDE=1         aperçu : saute les silhouettes de référence (quelques flammes peuvent changer)
#             REGLAGES="…"     options passées à compose (ex. REGLAGES="-bloom 1.2 -vignette .25")
set -euo pipefail
export LC_ALL=C
ICI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LARGEUR="${1:-1080}"; SORTIE="${2:-combat_${LARGEUR}.png}"; SS="${SS:-2}"
case "$LARGEUR" in ''|*[!0-9]*) echo "largeur invalide : $LARGEUR" >&2; exit 1;; esac

TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
COUCHES="${COUCHES:-$TMP/couches}"; mkdir -p "$COUCHES" "$TMP/bin" "$(dirname "$SORTIE")"

# largeur d'une couche déjà calculée (en-tête du fichier .lay), 0 si absente
largeur_couche() { [ -s "$1" ] && od -An -t d4 -j 4 -N 4 "$1" | tr -d ' ' || echo 0; }
etape() { # etape "nom" commande… : lance, chronomètre
  local nom="$1" t0 t1; shift; t0=$(date +%s.%N); "$@" 2>"$TMP/journal" || { cat "$TMP/journal" >&2; echo "échec : $nom" >&2; exit 1; }
  t1=$(date +%s.%N); awk -v n="$nom" -v a="$t0" -v b="$t1" 'BEGIN { printf "  %-13s %6.1f s\n", n, b - a }'
}

echo "Combat dans l'espace — ${LARGEUR} x $((LARGEUR * 16 / 9))"
compiler() { local p; for n in decor energie compose heros rival; do g++ -std=c++17 -O3 -march=native -ffast-math -fopenmp "$ICI/src/$n.cpp" -o "$TMP/bin/$n" -lz & done; for p in $(jobs -p); do wait "$p" || return 1; done; }
etape compilation compiler
personnage() { # personnage nom largeur dossier étiquette
  if [ "${REPRISE:-0}" = 1 ] && [ "$(largeur_couche "$3/$1.lay")" = "$2" ]; then echo "  $4 : couche reprise"; return; fi
  etape "$4" "$TMP/bin/$1" -w "$2" -ss "$SS" -lay "$3/$1.lay" -o "$TMP/$1.png"
}
for n in heros rival; do personnage "$n" "$LARGEUR" "$COUCHES" "$n"; done
# L'énergie épouse les silhouettes. Elle lit toujours les mêmes, calculées à 1080 px : flammes, langues et
# étincelles gardent exactement la même forme et la même place à toutes les tailles.
REF="$COUCHES"
if [ "$LARGEUR" != 1080 ] && [ "${RAPIDE:-0}" != 1 ]; then
  REF="$COUCHES/ref1080"; mkdir -p "$REF"; for n in heros rival; do personnage "$n" 1080 "$REF" "$n (réf.)"; done
fi
etape decor "$TMP/bin/decor" -w "$LARGEUR" -o "$COUCHES/decor.lay"
etape energie "$TMP/bin/energie" -d "$COUCHES" -ref "$REF" -w "$LARGEUR"
# shellcheck disable=SC2086
etape assemblage "$TMP/bin/compose" -d "$COUCHES" -w "$LARGEUR" -o "$SORTIE" ${REGLAGES:-}
echo "→ $SORTIE"
