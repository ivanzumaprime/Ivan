# Voyage — 3 images → 9 s de cinématographie 3D (JavaScript / WebGL2)

Rendu final : `voyage_1080p60.mp4` — 1080 × 1920, 60 fps (le moteur rend aussi en 4K : `node render.js out.mp4 1 60`), 9 s, sans son, sans texte, aucune ressource externe.

## Le principe : chaque image est reconstruite en scène 3D

| Étape | Outil | Résultat |
|---|---|---|
| Détail 4K | Swin2SR ×4 (`tools/upscale.py`) | textures natives 3764 × 6688 |
| Profondeur | Depth Anything V2 (`tools/depth.py`) | carte de disparité |
| Détourage | rembg BiRefNet / ISNet (`tools/segment.py`) | alpha du garçon |
| Plan de fond « clean plate » | LaMa (`tools/prep3d.py`) | arrière-plan reconstruit **derrière** le garçon et les objets proches |
| Vue du hublot | LaMa (`tools/pano3.py`) | paysage isolé, projeté à l'infini |

`engine.js` empile trois couches maillées et déplacées par la profondeur :
1. **plate** (fond inpainté, prolongé hors cadre),
2. **monde** (l'image d'origine, déchirée aux discontinuités de profondeur),
3. **héros** (le garçon en relief à alpha doux — visage et proportions intacts).

Une vraie caméra perspective (orbite, travelling, dolly-zoom, roulis, focale) se déplace dans ces scènes.

## Pipeline HDR (par image)
eau ombrée (vagues, reflets du soleil, réfraction, caustiques) → profondeur de champ à lentille mince avec bokeh →
particules 3D (poussières lumineuses, **gouttes et bulles réfractives** qui réfractent le monde derrière elles) →
**flou de mouvement par reprojection 3D** → bloom, traînées anamorphiques, rayons divins, fantômes d'optique →
plan **dessus/dessous l'eau**, gouttes sur l'objectif, flashs → tone mapping filmique et étalonnage.

## Mise en scène
- **0–4 s ponton** : téléobjectif serré sur le sac et le poteau → crash-zoom arrière latéral → révélation →
  orbite 3D (±14°) autour du garçon, falaises qui pivotent derrière lui → **effet vertigo** (recul ×1,9 + focale 22°,
  le décor enfle derrière lui) → plongée « FPV » qui file **entre le garçon et le poteau** jusqu'à l'eau.
- **Transition 1** : franchissement de la surface (ménisque), gerbe de bulles 3D, rayons sous-marins, surface vue de dessous.
- **4–6 s kayak** : remontée depuis le fond → **plan dessus/dessous** (ligne d'eau ondulante, fond marin sous la coque
  transparente) → coup de pagaie → **bullet time** : temps ralenti à 4 %, la caméra tourne autour des gouttes figées →
  reprise brutale → recul + éclat lumineux sur l'eau.
- **Transition 2** : l'image du kayak se retrouve **dans le hublot** de l'avion — la caméra recule hors de la fenêtre.
- **6–9 s avion** : nuages qui défilent devant le hublot, souvenir qui se dissout dans la vue aérienne →
  recul et pivot avec **mise au point qui bascule** du hublot au visage → rayons dorés, poussières dans la lumière →
  rapprochement et stabilisation finale.

## Re-rendre
```bash
node render.js voyage_4k60.mp4 1 60                    # 4K 60 fps (~10 s/image en logiciel)
node render.js /tmp/frames 0.25 60 --frames --lowres   # aperçu rapide en images
```
Assets lourds non versionnés : `assets/img*_x4.png` (`python3 tools/upscale.py 1 2 3`) et `tools/models/`
(modèles ONNX : Depth Anything V2 small, LaMa, Swin2SR). Ordre : upscale → depth → segment → prep3d → pano3.
