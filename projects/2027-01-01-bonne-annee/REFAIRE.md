# Bonne année 2027 — refaire ou modifier le montage

Le rush (`dji_mimo_20270101_175210…mp4`) n'est pas dans le dépôt : Ivan doit le renvoyer si la session a été recréée.
Le fichier reçu était en 360×640 (compressé à l'envoi). Avec l'original en HD, tout le reste est réutilisable tel quel.

Déroulé visuel complet, seconde par seconde : en tête de `comp.html`. Les fichiers `carte.js`, `planche.py`, `src/carte.py` et `src/calques.py`
viennent d'une première version du plan (images envoyées dans une autre session) et ne servent pas à cette V1.

Modèles (dossier `~/.cache/ivan-models`, ou variable `IVAN_MODELES`) : `face_landmarker.task` et `rvm.onnx`, adresses en tête de
`tools/visage_mediapipe.py` et `tools/detourage_prises.py`. npm : `three@0.170 esbuild world-atlas @fontsource/m-plus-rounded-1c`.

Déjà dans le dépôt : calques des trois affiches (`a/r_*`, `a/c_*`, `a/o_*`), écusson, pose de la tête, trajectoire du ballon, scènes 3D compilées.
Les autres calques et tous les rendus (`.gitignore`) se refont avec les étapes ci-dessous.

Depuis ce dossier :

1. Coupe : `rush.mp4` + `audio16k.wav` (mono 16 kHz), puis `python3 ../../tools/coupe_prises.py "$(cat coupe.json)" --niveau` → `fr/`, `cut.mov`, `cuts.json`.
2. Tête et menton : `../../tools/visage_mediapipe.py` → `facetrack.js`, `mentontrack.js`. Détourage d'Ivan : `../../tools/detourage_prises.py` → `fg/`.
3. Sous-titres : `../../tools/mkcap.py sous-titres.txt 89.4667`, puis `node ../../tools/sous_titres_par.js captions.json subpng 1080 1920 30 89.4667 4`.
4. Données 3D dans `a/` : `../../tools/ballons.py <police m-plus-rounded 900> a/ballons.js 0 1 2 5 6 7 8 etoile`, `src/globe.py <node_modules>`,
   `src/donnees.py`, `../../tools/pose_tete.py 352 388` (toque), `src/jongle.py` (ballon sur la tête).
5. Objets 3D : `cd src && esbuild ballons3d.js --bundle --minify --outfile=ballons3d.bundle.js`, puis `src/rendu3d.sh 1` à `4` en parallèle → `b3/`.
6. Images : détourer `a/m_bureau.png` (0.4), `a/m_cr7.png` et `a/m_genesio.png` (0.35) avec `../../tools/detourage_rvm_image.py` depuis les affiches
   citées dans `src/affiches.py`, puis `src/affiches.py`, `src/emotions.py`, `src/mur.py`.
7. Rendu : `render.js comp.html out --dur 89.4667 --cam fr/%04d.jpg --workers 4` (≈ 4 min ; `--from/--to` pour un seul passage), puis `assemble.py`
   avec `--audio cut.mov --subs subpng/sub_%05d.png --sfx sfx.json`.
8. Contrôles : `../../tools/controle_tete.py`, `../../tools/verif_blancs.py 0.30 -44`, `qa.py`, retranscription de la vidéo finale.
