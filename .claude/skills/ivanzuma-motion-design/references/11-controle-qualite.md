# 11 — Contrôle qualité et correction

Sources : HyperFrames `review.md` (mesurer puis regarder, questions, notes P0/P1/P2, note de livraison),
`motion.md` (assertions de mouvement, défauts courants), VisualxIntelligence `motionmaxxing` (gates calculés sur le
rendu, jamais « justifiés ») et `docs/techniques.md` (l'agent regarde ses propres images, juge séparé), charlie947
(contrôle d'images à des instants nommés), règles Ivanzuma. Outils : `qa.py`, `sheet.py`, `render.js --at`.

## 1. Mesurer

```bash
S=.claude/skills/ivanzuma-motion-design/scripts
python3 $S/qa.py video.mp4 --expect <durée>         # gates G0–G3, loudness, cadence des événements
python3 $S/sheet.py video.mp4 sheet.jpg --every 0.5  # toute la vidéo
python3 $S/sheet.py video.mp4 phone.jpg --at <t1,t2,…> --w 360   # lisibilité téléphone
python3 $S/sheet.py video.mp4 cut.jpg --around <t>   # une coupe image par image (−6 … +6)
```
| Gate | Échec si |
|---|---|
| G0 | durée ≠ prévue, pas de son, son muet |
| G1 | 1re image vide/noire (la facecam doit être là dès l'image 0) |
| G2 | plus de 3 images plates/noires d'affilée |
| G3 | plus de 2 s sans changement visible (règle : quelque chose change toutes les 1–2 s) |
| info | cadence (écart médian et max entre événements), LUFS (cible −14), crête (≤ −1 dBTP) |
Un seuil est une question, pas une vérité : un maintien volontaire est accepté s'il est dit dans la note.

## 2. Regarder (dans cet ordre)

1. Décrire chaque image de la planche en une phrase comme un inconnu ; un objet qu'il faudrait expliquer = P0.
2. Sans le son, les images racontent-elles encore la vidéo ?
3. Questions sur la planche :
   - Ça se lit comme ce que c'est ? (logo reconnaissable, joueur pas déformé, photo pas coupée)
   - Le sujet se détache du fond ? Un seul point focal ?
   - Cadrage : rien sur le visage d'Ivan sauf insert C ; rien collé aux bords ; pas de collision avec les sous-titres ;
     rien d'important dans les 250 px du bas.
   - Timing : chaque texte reste assez longtemps (0,5 s + 0,3 s/mot) ; rien qui « pope » sans mouvement ; pas de saut
     à une coupe ; pas tout sur la même courbe.
   - Tics de film généré : tout qui flotte/respire, titres qui glissent après arrivée, même entrée partout, rebonds
     sur tout, fondus entre chaque plan.
   - Règles de `CLAUDE.md` : chaque règle apprise est-elle respectée ? (sous-titres preset + halo noir, zooms doux,
     pas de fondu au début, compos au-dessus de la tête avec parcimonie, son d'insert…)
4. Planche téléphone (360 px) : tout texte destiné à être lu se lit.
5. Bandes autour de chaque transition : loi du vecteur (05 §1) respectée, zéro chevauchement, pas de flash blanc.

## 3. Noter et corriger

Une ligne par problème : `t=4.2s · où · problème → correction exacte · ce qui ne change pas`.
- **P0** casse la lecture ou le contrat (illisible, faux, cassé, règle de CLAUDE.md non respectée).
- **P1** affaiblit la vidéo (tronçon mort, chute molle, coupe qui saute).
- **P2** finition.
Corriger tous les P0, les P1 qui valent leur temps : texte d'abord, puis timing, puis détail. Re-rendre seulement ce
qui a changé (`render.js --from/--to` ou `--at`). Si une correction ne tient pas : comparer les images juste avant et
juste après, lister les différences, changer seulement la ligne en cause. Une vidéo « chargée » : enlever un tiers du
mouvement et garder ce qui guide l'œil. Ne jamais noter la vidéo sur 10.

## 4. Défauts techniques fréquents

| Symptôme | Cause habituelle |
|---|---|
| Image vide ou figée | erreur JS (voir la console renvoyée par `render.js`), image non décodée avant `seek` |
| Police de secours sur l'image 0 | police non chargée avant la 1re image (`window.ready`) |
| Rendu différent d'une fois à l'autre | `Math.random`, `Date`, animation CSS, mesure de layout pendant l'animation |
| Saut à une coupe | états différents de part et d'autre : `sheet.py --around` |
| Flash blanc pendant une transition | fond de page transparent : `#world` doit être opaque |
| Calque resté visible après sa fenêtre | la fonction ne remet pas `opacity=0` hors de `[t0, t1]` |
| Flou qui reste | `filter` non remis à `''` au repos |
| Logo qui « clignote » en 3D | `backface-visibility` oublié ou rotation qui passe par 90° exactement sur une image |

## 5. Note de livraison (courte, dans le chat)

Les choix créatifs faits ; ce qui a été mesuré vs seulement regardé (le son est mesuré, pas écouté) ; le plan le plus
faible et ce qu'on changerait avec plus de temps ; les avertissements gardés volontairement et pourquoi. Puis
attendre le « OK » d'Ivan avant de ranger dans `exports/ivanzuma/`.
