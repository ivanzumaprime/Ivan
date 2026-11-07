# UCL 3D — 31 s, 1080×1920, 60 FPS

Reconstruction cinématographique en vraie 3D des 14 illustrations, calée sur
« Hala Madrid » (extrait 3 s → 34 s, 129 BPM). Aucun texte ajouté.

## Pipeline
1. **Profondeur IA** — `tools/depth.py` : Depth Anything V2 (ONNX) → carte de profondeur par image.
2. **Calques 3D** — `tools/layers.py` : premier plan détouré par la profondeur, coutures de
   discontinuité, arrière-plan reconstruit par inpainting (révélé par la parallaxe),
   profondeur 16 bits étendue pour des silhouettes sans étirement, cartes du tableau
   des scores isolées comme objets indépendants.
3. **Moteur** — `engine.js` (WebGL2) : maillages déplacés par la profondeur, caméra
   perspective réelle, G-buffer (profondeur + vecteurs vitesse), motion blur par
   vélocité, profondeur de champ bokeh, bloom, streaks anamorphiques, god rays,
   éclairage dynamique (normales reconstruites, spéculaire, rim), particules 3D
   instanciées (confettis, poussière, étincelles, flashs de tribune), éclats de verre,
   désintégration en 160 000 particules, effondrement gravitationnel avec lentille,
   onde de choc, volets 3D split-flap, impact frames anime.
4. **Mise en scène** — `story.js` : chaque coupe et chaque impact est posé sur les temps
   détectés dans la musique (drop à 15,58 s, reprise à 22,94 s, 7 cartes sur 7 temps).
5. **Rendu** — `render_all.sh` / `render.js` : Chromium headless image par image → ffmpeg.

## Assets requis non versionnés
`tools/depth.py` attend le modèle `depth-anything-v2-base` ONNX (Hugging Face, onnx-community).
