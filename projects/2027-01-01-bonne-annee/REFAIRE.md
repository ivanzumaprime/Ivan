# Bonne année 2027 — refaire ou modifier le montage

**Version actuelle : V5, validée par Ivan** (V4 + musique `music_bed.m4a`, faite par `../../tools/musique_fond.py ../../assets/music/musique_motivacional.m4a 89.4667 --constant`).
Image : V4 (retours d'Ivan du 2027-01-01 ; V2 = commit `d1aa0c2`, V3 = `c1ee0ad`). Déroulé visuel seconde par seconde : en tête de `comp.html`.
La V1, avec tous les objets qu'Ivan a fait retirer, est dans le commit `77dc216` (les scripts et calques `a/r_*`, `a/c_*`, `a/o_*` qui restent ici ne servent plus à la V2,
pas plus que `carte.js`, `planche.py`, `src/carte.py`, `src/calques.py` d'un premier plan).

Le rush n'est pas dans le dépôt : original HD (HEVC 1728×3072, 2,5 Go) sur le Google Drive d'Ivan, à lui redemander. Le fichier du chat est en 360×640.

Modèles (dossier `~/.cache/ivan-models`, ou variable `IVAN_MODELES`) : `face_landmarker.task` et `rvm.onnx`, adresses en tête de
`tools/visage_mediapipe.py` et `tools/detourage_prises.py`. npm : `three@0.170 esbuild @fontsource/m-plus-rounded-1c`.

Depuis ce dossier :

1. Coupe : dans un dossier contenant `rush.mp4` (HD), `python3 tools/coupe_hd.py <ce dossier> 0.044` → `fr/`, `cut.wav`, `cut16k.wav` (≈ 1 min 15) ; lier `fr/` ici.
2. Tête et menton : `../../tools/visage_mediapipe.py` → `facetrack.js`, `mentontrack.js`. Détourage d'Ivan, seulement la prise du drapeau :
   `../../tools/detourage_prises.py 0 1 8` → `fg/`.
3. Sous-titres : `../../tools/mkcap.py sous-titres.txt 89.4667`, puis `node ../../tools/sous_titres_par.js captions.json subpng 1080 1920 30 89.4667 4`.
4. Données 3D dans `a/` : `../../tools/ballons.py <police m-plus-rounded 900> a/ballons.js 0 1 2 5 6 7 8 etoile`, `src/donnees.py`.
5. Objets 3D : `cd src && esbuild ballons3d.js --bundle --minify --outfile=ballons3d.bundle.js`, puis `src/rendu3d.sh 1` à `5` en parallèle → `b3/` (≈ 2 min).
6. Insert OM : `python3 src/gouiri.py <png d'Ivan>` → `a/gouiri_coupe.png`, `a/coupe_masque.js`, `a/om_rond.png` (déjà dans le dépôt).
   Photos du Real et de Ronaldo : `python3 src/photos.py <Ronaldo 1000> <Real 16>` → `a/ron_1000.jpg`, `a/real_16.jpg` (déjà dans le dépôt).
7. Rendu : `render.js comp.html out --dur 89.4667 --cam fr/%04d.jpg --workers 4` (≈ 4 min ; `--from/--to` pour un seul passage), puis `assemble.py`
   avec `--audio cut.wav --subs subpng/sub_%05d.png --sfx sfx.json`.
8. Contrôles : `../../tools/controle_tete.py`, `../../tools/verif_blancs.py 0.30 -44`, `qa.py`, retranscription de la vidéo finale.
