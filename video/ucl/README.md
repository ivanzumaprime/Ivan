# THE UCL AWAITS — motion design 2.5D en JavaScript

Vidéo verticale 1080×1920, 60 fps, 32,5 s (1950 images), générée image par image par un moteur
WebGL2 à partir des 15 illustrations de `source/`.

## Pipeline

1. **Préparation (Python, `prep/`)**
   - `upscale.py` : Real-ESRGAN (anime 6B) ×4 puis rééchantillonnage ×2 → textures 1882×3344.
   - `segment.py` + `spec.py` : SAM 2.1 (hiera-large) détoure chaque élément (joueurs, trophées,
     drapeaux, écran, ballon…) à partir de boîtes/points définis dans `spec.py`.
   - `depth.py` : Depth Anything V2 Large → carte de disparité de chaque image.
   - `build_layers.py` : reconstruction en couches :
     - **plan de fond** : objets retirés et cadre étendu (outpainting) par LaMa, profondeur
       interpolée en membrane (push-pull) derrière les objets ;
     - **couches objets** : alpha doux (guided filter sur l'image ×2), parties cachées derrière les
       couches plus proches reconstruites par LaMa, disparité propre à chaque couche ;
     - couches spéciales : filet et traînée du ballon (scène 13) extraits par clé de luminance,
       panneaux de score (scène 14) en plans rigides, écran TV (scène 12) en plan 3D.
2. **Rendu (JavaScript/WebGL2, `engine/`)**
   - chaque couche est un maillage dense déplacé par sa carte de profondeur, vu par une caméra
     perspective 3D (orbites, travellings, contre-plongées, rotations) ;
   - shaders : reflets métalliques dépendant de la caméra et balayage lumineux sur les trophées,
     drapeaux animés (onde de tissu + ombrage des plis), filet qui ondule à l'impact, vol du ballon,
     lueur des panneaux, trame RVB de l'écran ;
   - post-production : profondeur de champ (bokeh par gather), flou de mouvement par vecteurs
     vitesse, confettis/herbe/poussière en particules 3D (bokeh + étirement de mouvement), bloom,
     étoiles de projecteurs, rayons volumétriques, étalonnage, grain ;
   - transitions motivées : révélation par la lumière ou par l'ombre, portails géométriques
     (reflet de la pelouse dans la coupe, écran du vestiaire, mailles du filet), whip directionnel,
     éclatement radial.
   - `render.js` pilote Chromium headless (Playwright) et envoie les images brutes à ffmpeg.

## Reproduire

```bash
python3 prep/upscale.py source $WORK/up2x
python3 prep/segment.py source $WORK/masks
python3 prep/depth.py $WORK/depth source/*.png
python3 prep/build_layers.py 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15   # -> assets/
node engine/render.js video ucl_awaits.mp4                          # 1950 images
node engine/render.js stills qa/ 0 100 200                          # images de contrôle
```

## Contrôle qualité effectué

Images de contrôle rendues et inspectées pour chaque scène (planches-contact), puis une passe complète
toutes les 12 images. Défauts trouvés et corrigés pendant l'itération :

- **Anneaux de cheveux fantômes** derrière les joueurs (scènes 4, 5) : les pointes de cheveux hors du
  masque SAM étaient recopiées par LaMa dans la couche arrière → les objets plus proches sont désormais
  cachés à LaMa, la bande de contact (13 px) est resynthétisée et l'extension cachée s'estompe.
- **Pointes/échardes de géométrie** (doigt de Mourinho, chevelures) : Depth Anything « bave » la
  profondeur du fond sur ~10 px de bord → profondeur échantillonnée 9 px à l'intérieur de la silhouette,
  îlots isolés ignorés, valeurs bornées à la plage intérieure de la couche.
- **Panneaux de score** (scène 14) : la partie cachée par la main est reconstruite à l'identique en
  recopiant les pixels du même panneau deux rangées plus bas (même écusson, même cadre) — aucun score,
  écusson ou texte n'est réinventé.
- **Ouverture des tunnels** (scènes 2, 11) : le stade vu par l'ouverture était estimé *devant* les
  joueurs → fond forcé à l'infini et prolongé par diffusion douce au lieu d'être halluciné.
- **Zones hors reconstruction** : passe de remplissage par mipmaps (jamais de noir).
- Caméras recalées (angles ≤ ~12°, trajectoires à œil explicite dans les tunnels, orbite inversée en
  scène 8 pour réellement contourner le défenseur, scène 15 centrée dans le cercle).

## Limites connues

- Reconstruction 2.5D à partir d'une seule image : les orbites restent volontairement modérées ;
  au-delà, les parties jamais vues (dos des joueurs, intérieur du trophée) devraient être inventées.
- Les poses des joueurs, du gardien et du ballon d'origine sont conservées (pas d'animation de
  personnage) ; seuls le ballon de la scène 13 (le long de sa traînée visible), les drapeaux, le
  filet et les panneaux sont animés.
