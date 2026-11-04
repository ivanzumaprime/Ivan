# Voyage — animation JavaScript (3 images, 9 s, 9:16, 4K 60 fps)

Rendu final : `voyage_4k60.mp4` (2160 × 3840, 60 fps, 9 s, sans son, sans texte).

## Comment ça marche

Chaque image devient une scène 2,5D rendue en **WebGL2** (`engine.js`) :

| Couche | Source | Rôle |
|---|---|---|
| Couleur 4× | Swin2SR (`tools/upscale.py`) | détail natif en 4K |
| Profondeur | Depth Anything V2 (`tools/depth.py`) | parallax multicouche par ray-march (orbite + dolly) |
| Détourage | rembg BiRefNet / ISNet (`tools/segment.py`) | le garçon reste rigide et net (relief réduit, motion blur atténué) |
| Masques FX | `tools/prep_maps.py` | eau (ondulations, reflets, caustiques), palmiers + rubans, hublot |

Passes : scène (parallax + FX) → particules d'éclaboussures → bloom ¼ res → post (motion blur dérivé
de la caméra, aberration chromatique, transitions, flash, vignette, grain).

Caméra : keyframes par scène, interpolation Hermite (Catmull-Rom, zoom en log), clamp automatique pour
ne jamais sortir de l'image.

## Storyboard réalisé

- **0–4 s ponton** : départ sur le sac, travelling latéral + avancée diagonale, révélation du garçon,
  orbite 3D (falaises / bateau / ponton à vitesses différentes), palmiers et rubans qui ondulent, eau animée,
  poussée vers le visage, puis **plongée inclinée** en passant près de sa jambe jusqu'à l'eau sous la proue.
- **Transition 1** : la surface de l'eau monte et avale l'image (ligne d'écume + réfraction).
- **4–6 s kayak** : entrée qui glisse sur l'eau en continuant le virage, descente vers la coque transparente
  et les poissons (caustiques + réfraction), coup de pagaie (la pale pivote autour de la main), gerbes
  d'éclaboussures, poussée vers un reflet.
- **Transition 2** : le reflet devient un flash doré qui se transforme en lumière du hublot.
- **6–9 s avion** : gros plan sur le hublot (paysage qui défile, nuages plus vite que les îles), recul avec
  rotation pour révéler le garçon et son passeport, rapprochement du visage en gardant le hublot,
  stabilisation finale avec une lumière qui monte.

## Re-rendre

Les images 4× (`assets/img*_x4.png`, ~20 Mo chacune) ne sont pas versionnées : `python3 tools/upscale.py 1 2 3`
(modèle Swin2SR dans `tools/models/`). Sans elles, le moteur retombe sur les originaux.

```bash
npm i playwright   # (pré-installé dans l'environnement de rendu)
node render.js voyage_4k60.mp4 1 60          # 4K 60 fps
node render.js preview.mp4 0.25 30 --lowres  # aperçu rapide
```
Aperçu temps réel : servir le dossier en HTTP et ouvrir `index.html?scale=0.3`.
