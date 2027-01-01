# Endrick, l'excuse de Mourinho — refaire ou modifier le montage (V3)

Déroulé visuel : en tête de `comp.html`. Rush non versé au dépôt : fichier du chat en 540×960 (original DJI plus net à redemander à Ivan).
Musique : « Club disparu » (Ivan voulait une musique triste ; variante envoyée : Lacrimosa). V1 et V2 : « PSG – Villa ».

Depuis ce dossier :

1. Coupe : dans un dossier contenant `rush.mp4` et `audio16k.wav`, `tools/coupe_prises.py "$(cat segs.json)"` → `cut.mov`, `fr/` ; lier `fr/`, `out/`, `subpng/` ici.
2. Tête et menton : `../../tools/visage_mediapipe.py mesure k 2` (k = 0, 1) puis `lisse 2`.
3. Images : `../../tools/detourage_rvm_image.py <image> <png> .4`, puis `src/calques.py` (usage en tête du fichier) → `a/` (déjà dans le dépôt).
4. Sous-titres : `../../tools/mkcap.py sous-titres.txt 27.4`, puis `node ../../tools/sous_titres_par.js captions.json subpng 1080 1920 30 27.2333 4`.
5. Musique : `../../tools/musique_fond.py ../../assets/music/musique_club_disparu.m4a 27.2333 --constant`.
6. Rendu : `render.js comp.html out --dur 27.2333 --cam fr/%04d.jpg --workers 4` (≈ 40 s), puis `assemble.py --audio cut.mov --subs subpng/sub_%05d.png --sfx sfx.json`.
7. Contrôles : `../../tools/controle_tete.py` (sans facecam : 1.9-4.3, 25.9-28), `../../tools/verif_blancs.py 0.30 -44`, `qa.py`, retranscription.
