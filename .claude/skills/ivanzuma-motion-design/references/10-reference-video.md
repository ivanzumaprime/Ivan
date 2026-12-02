# 10 — Analyser et reproduire une vidéo de référence

Sources : charlie947 `reference-to-motion` (référence de MOUVEMENT vs référence de LOOK, décomposition en 5 lignes),
HyperFrames `look.md` (« une référence donne sa grammaire, jamais son contenu », mesuré vs estimé) et
`reverse-any-video` (reconstruire calque par calque puis comparer image par image), VisualxIntelligence
`video-reference-study` (observer → extraire une méthode transférable → appliquer → faire le bilan).
Outil : `scripts/ref-analyze.py`, `scripts/sheet.py`.

## 1. Deux types de références

- **Référence de mouvement** (une vidéo) : donne le rythme, les changements de plan, l'idée qui porte la vidéo.
- **Référence de look** (image, site, charte, capture) : donne couleurs, polices, matière.
On ne copie jamais le contenu d'une référence (logo, texte, personnages, montage image par image d'une autre
créatrice/créateur) : on reprend sa **grammaire** et on l'applique au sujet d'Ivan, avec ses images.

## 2. Mesurer (la machine)

```bash
python3 .claude/skills/ivanzuma-motion-design/scripts/ref-analyze.py ref.mp4 projects/<p>/ref/
```
→ `report.md` (coupes, durée des plans médiane/min/max, énergie de mouvement par 0,5 s, plans longs),
`sheet_all.jpg` (une image / 0,5 s), `cuts.jpg` (avant/après chaque coupe), `frames/`.
Pour un geste précis (une transition, une entrée de titre) : `sheet.py ref.mp4 strip.jpg --around <t>` (13 images
autour de l'instant, image par image) et lire les images une à une.

## 3. Décrire (l'œil) — en 6 lignes, en marquant mesuré / estimé

1. **Rythme** : durée des plans, où ça accélère (mesuré).
2. **Changements de plan** : comment une scène devient la suivante (iris ? whip ? objet qui grandit ?).
3. **Texte** : taille (% de la hauteur), graisse, comment il entre et sort, combien de temps il tient.
4. **Couleur et lumière** : fond, accent, halos, grain.
5. **Caméra et profondeur** : poussées, parallaxe, 3D.
6. **L'idée** qui porte la vidéo.
Pour chaque technique, estimer durée (en images), courbe (traîne longue ? symétrique ? dépassement ?), amplitude
(px, %, degrés) en comptant les images sur la bande `--around`.

## 4. Traduire pour Ivanzuma

- Garder ce qui sert le format facecam + inserts ; adapter aux zones 9:16 (03) et aux règles de `CLAUDE.md`.
- Écrire la recette (comme dans 12) : état de départ, état d'arrivée, timing en secondes, le détail qui la rend premium,
  quand l'utiliser.
- Construire la recette en fonction de `t`, la rendre sur 3–5 instants, comparer côte à côte avec la référence
  (`sheet.py` sur les deux vidéos aux mêmes instants relatifs), ajuster durée → courbe → amplitude, dans cet ordre.
- Si la technique est réutilisable, l'ajouter à `lib/effects.js` + une ligne dans `12-catalogue-effets.md`
  (le skill s'enrichit à chaque montage).
