# Anime Fight — combat anime 30 s, 100 % Three.js

Court-métrage d'action en cel-shading (une fille au couteau contre un garçon aux éclairs verts, ville en ruines au crépuscule),
entièrement généré par code : géométrie procédurale, shaders toon, visages dessinés en Canvas 2D, aucune image ni modèle externe.

- Sortie : `out/anime_fight_30s.mp4` — 1080×1920 (9:16), 60 i/s, 30 s, H.264 / yuv420p, sans audio.
- Toute l'animation est une fonction pure du temps : `window.renderFrame(t)` (t en secondes) donne toujours la même image.

## Lancer

```bash
npm install                      # three.js (seule dépendance du projet)
# Aperçus (planche-contact dans previews/) — Playwright + Chromium requis
node tools/still.cjs test --t 0.5,4.4,10.3,19.6,25.8,29.9
# Rendu complet + encodage
node tools/render.cjs --workers 4 --out out/anime_fight_30s.mp4
# Contrôle qualité du fichier final
bash tools/qa.sh out/anime_fight_30s.mp4
```

`tools/render.cjs` accepte `--w --h --fps --start --end --workers --crf --frames <dossier> --resume --keep`.
Pour un aperçu rapide : `node tools/render.cjs --w 540 --h 960 --fps 30 --out out/preview.mp4`.

## Structure

| Fichier | Rôle |
|---|---|
| `src/timeline.js` | Storyboard : 16 plans, caméras, chorégraphie, déclenchement des effets |
| `src/poses.js` | Bibliothèque de poses (cibles IK), miroir, interpolation |
| `src/character.js` | Personnages procéduraux, solveur IK analytique, jupe dynamique |
| `src/faces.js` | Visages et expressions dessinés en Canvas 2D |
| `src/toon.js` | Shader cel-shading deux tons, contours encrés (coque inversée) |
| `src/environment.js` | Ciel, sol peint, ruines, incendies, fumée, braises |
| `src/fx.js` | Éclairs, arcs de lame, poussière, débris, ondes de choc, fonds de vitesse |
| `src/post.js` | MSAA, écran partagé, bandeau « regard », bloom, images d'impact, lignes de vitesse |
| `src/stage.js` | Assemblage de la scène, ombres projetées, réglage par vue |
| `tools/` | Rendu parallèle (Chromium headless), planches-contact, contrôle qualité |

Le journal de production et le storyboard détaillé sont dans `PROGRESS.md`.
