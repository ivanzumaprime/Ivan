# JJ Gabriel au Real — refaire ou modifier le montage (V3)

Déroulé visuel : en tête de `comp.html`. Rush non versé au dépôt : fichier du chat en 720×1280 (original DJI plus net à redemander à Ivan).
« officiellement » est dans le script mais Ivan ne le dit dans aucune prise. Musique : « Mbappé – CR7 » (`music_bed.m4a`).

Depuis ce dossier :

1. Coupe : dans un dossier contenant `rush.mp4` et `audio16k.wav`, `tools/coupe_prises.py "$(cat segs.json)"` → `cut.mov`, `fr/` ; lier `fr/` ici (et `out/`, `subpng/`).
2. Tête et menton : `../../tools/visage_mediapipe.py mesure k 3` (k = 0, 1, 2) puis `lisse 3`. Dans `mentontrack.js`, le zoom mini de la dernière prise est ramené à 1.357
   (le menton le plus bas arrive quand la facecam est déjà cachée).
3. Images : `../../tools/detourage_rvm_image.py <image> <png> .4` pour le tunnel et le Ballon d'Or, puis `src/calques.py` (usage en tête du fichier) → `a/` (déjà dans le dépôt).
4. Sous-titres : `../../tools/mkcap.py sous-titres.txt 21.2`, puis `node ../../tools/sous_titres_par.js captions.json subpng 1080 1920 30 21.0333 4`.
5. Rendu : `render.js comp.html out --dur 21.0333 --cam fr/%04d.jpg --workers 4` (≈ 45 s), puis `assemble.py --audio cut.mov --subs subpng/sub_%05d.png --sfx sfx.json`.
6. Musique : `../../tools/musique_fond.py ../../assets/music/musique_mbappe_cr7.m4a 21.0333 --constant` (écrit `music_bed.m4a` et `sfx.json`). Pour changer seulement le son : `assemble.py --video <vidéo> …`.
7. Contrôles : `../../tools/controle_tete.py` (passages sans facecam : 4.65-8.9, 11.05-12.57, 19.03-22), `../../tools/verif_blancs.py 0.30 -44`, `qa.py`, retranscription.
