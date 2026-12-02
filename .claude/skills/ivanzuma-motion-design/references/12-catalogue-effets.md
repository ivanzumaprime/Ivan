# 12 — Catalogue d'effets (Ivanzuma)

Chaque ligne : l'effet, quand l'utiliser dans une vidéo foot, où est le code. « FX » = prêt dans `lib/effects.js`,
« M » = brique dans `lib/motion.js`, « recette » = à construire avec les briques (instructions ci-dessous).
Règle : une compo = un mouvement différent ; varier les entrées (`enter`) et les maintiens (`idle`) d'un effet à l'autre.

## A. Inserts plein écran (traitement C)

| # | Effet | Quand | Code |
|---|---|---|---|
| A1 | Insert + iris depuis un point | l'image sort d'un objet/mot | `FX.insert({enter:'iris', from:[x,y]})` |
| A2 | Insert coupe sèche + flash + secousse | score humiliant, image choc | `FX.insert({enter:'cut'})` + `FX.impact` |
| A3 | Insert volet directionnel | enchaînement neutre dans le sens du courant | `FX.insert({enter:'wipe', dir:[1,0]})` |
| A4 | Insert whip | énergie, nouvelle idée | `FX.insert({enter:'whip'})` |
| A5 | Insert flou → net | ton plus posé, souvenir | `FX.insert({enter:'blur'})` |
| A6 | Panneaux d'une image partagée (2 époques, avant/après) | « en 2025… en 2026… » | `FX.splitPanels` |
| A7 | Photo en parallaxe 2.5D (fond flouté + détourage) | photo + PNG détouré fournis | recette 04 §3 + `M.layerTransform` |
| A8 | Image paysage dans un cadre 9:16 | photo horizontale | fond = même image floutée, image `contain` + ombre (03 §6) |
| A9 | Objet qui devient le monde | médaillon/carte qui grandit jusqu'au plein écran | recette B1 ci-dessous |

Maintien pendant l'insert (`idle`) : `kenburns`, `float`, `sway`, `drift`, `bounce` — un différent par image, 1–3 %.

## B. Compositions par-dessus la facecam (traitement B, zone du haut)

| # | Effet | Quand | Code |
|---|---|---|---|
| B1 | Carte 3D qui se retourne A → B | « il veut faire le Mourinho » | `FX.flipCard` |
| B2 | Duel de logos 3D + VS | affiche de match | `FX.logoDuel` |
| B3 | Chiffre qui roule et se pose | stat donnée par Ivan | `FX.stat` |
| B4 | Tampon verdict | « ABSURDE », « VIRÉ », « VALIDÉ » (1 par vidéo) | `FX.stamp` |
| B5 | Titre cinétique (blur / slam) | accroche, chapitre | `FX.kineticTitle` |
| B6 | Logo seul 3D avec reflet | présenter un club inconnu | `M.logo3d` + `M.setLogo` |

Rappel : Ivan a retiré les médaillons décoratifs (2026-12-02). Une compo du haut doit apporter une info nouvelle.

## C. Cartes héroïques

| # | Effet | Quand | Code |
|---|---|---|---|
| C1 | Carte joueur détouré (rayons, halo, balayage, nom, particules) | présenter/glorifier un joueur | `FX.playerCard` |
| C2 | Pile de cartes en ressort (3 joueurs/3 trophées) | énumérer | recette C2 |
| C3 | Joueur devant un titre géant | « LE BOSS », nom du joueur | recette C3 |
| C4 | Écho / traînée d'un détourage | vitesse, dribble | recette C4 |

## D. Désigner, expliquer

| # | Effet | Quand | Code |
|---|---|---|---|
| D1 | Projecteur sur un joueur dans une photo | « regardez lui » | `FX.spotlight` |
| D2 | Flèche courbe qui se dessine | tactique, désigner | `FX.drawArrow` |
| D3 | Barres de comparaison (stats duel) | chiffres fournis | recette D3 |
| D4 | Graphique barres → courbe (mêmes valeurs) | évolution sur une saison | recette D4 (charlie947 « chart morph ») |

## E. Transitions et accents

| # | Effet | Code |
|---|---|---|
| E1 | Cut-the-curve | `M.cutTheCurve` |
| E2 | Zoom-through / inverse (titres) | `M.zoomThrough` |
| E3 | Whip | `M.whip`, `FX.frameIn/Out` |
| E4 | Iris | `M.iris` |
| E5 | Volet | `M.wipe` |
| E6 | Dip cut | `M.dip` |
| E7 | Zoom d'accent facecam + vignette | `M.faceDrift({accents})` |
| E8 | Secousse d'impact | `M.shake`, `FX.impact` |
| E9 | Confettis / étincelles | `M.particles` |
| E10 | Glitch RGB (1 fois max) | recette E10 |

---

## Recettes

**B1/A9 — Objet qui devient le monde.** Un médaillon (cercle 380 px au-dessus de la tête) : sur le mot, le cercle
s'agrandit (`clip-path: circle(r at cx cy)`, r de 190 à 1950 px en 0,22–0,3 s, `M.E.enter`) en révélant l'insert ;
l'entourage n'a pas besoin de flou car la facecam est recouverte. Le médaillon et l'insert montrent la **même image**
(le médaillon en est un recadrage), sinon l'œil perd le fil.

**C2 — Pile en ressort.** 3 cartes (≈ 520×700) empilées à −4°, sur le mot : éventail à −14°, 0°, +14°, x ±260 px ;
chaque carte suit `M.spring(t - t0 - i*0.05, {zeta: [0.9, 0.7, 0.45][i]})` → la carte du dessus dépasse le plus.
Un fantôme pointillé de la position de départ reste 0,4 s.

**C3 — Joueur devant un titre géant.** Calques : fond (photo floutée) → titre Anton 380–520 px en couleur d'accent,
légèrement coupé par les bords → joueur détouré par-dessus (il « passe devant » les lettres). Le titre entre en
`zoomThrough` inverse (1,25 → 1), le joueur 0,1 s après par le bas sur ressort.

**C4 — Écho / traînée.** Pendant un déplacement rapide du détourage, 3–4 copies derrière lui aux positions
`f(t - k*0.03)`, opacités 0,45 / 0,3 / 0,18 / 0,1, teinte d'accent (`filter: drop-shadow(0 0 0 couleur) brightness`).
Les copies disparaissent quand la vitesse retombe (`M.velocity`).

**D3 — Barres de comparaison.** Deux colonnes (joueur A / joueur B), libellés à gauche, barres qui poussent depuis le
centre en cascade 60 ms, `M.E.enter` 0,5 s ; la valeur se pose sur le mot ; la barre gagnante prend la couleur
d'accent et un léger pop. Chiffres d'Ivan uniquement, sinon « EXEMPLE ». Sous les sous-titres (y > 1300) ou en C.

**D4 — Barres → courbe.** Les mêmes valeurs : chaque barre s'amincit en trait (gauche → droite, cascade), puis la
courbe se dessine (`stroke-dashoffset`) avec un remplissage qui apparaît dessous ; chaque point pop quand la ligne
l'atteint ; la dernière valeur prend l'accent et une étiquette. Les valeurs ne changent jamais (confiance).

**E10 — Glitch RGB.** 3 copies du calque en `mix-blend-mode:screen` teintées R/G/B (filtres `drop-shadow` colorés ou
SVG `feColorMatrix`), décalées de ±4–12 px sur x pendant 2–4 images, avec 1–2 bandes horizontales décalées
(`clip-path: inset()`), puis retour net. Sur le mot le plus choquant seulement.

---

## Réservoir avancé (pour les futures productions)

- **Générique 3D Three.js** (charlie947 `title-sequence-3d`) : rue de nuit, enseignes lumineuses aux logos fournis,
  travelling lent, titre final en bas à gauche. Voir 04 §5.
- **Logo en particules** qui s'assemblent (fin de vidéo, signature Ivanzuma) : N points tirés dans le PNG du logo
  (pixels opaques), positions de départ aléatoires à graine fixe, convergence `M.E.enter` avec cascade par distance.
- **Texte masqué par une image** (charlie947 « masked type ») : le mot en contour, l'image monte dans les lettres.
- **Typographie élastique** (charlie947) : lettres qui s'étirent depuis la lettre centrale sur une ligne de base fixe.
- **Kinetic type vault** (VisualxIntelligence, 39 effets) : stack, roll, pixel-scan, ink-flood, chroma-glow… (06 §5).
- **Clip musical motion design** (VisualxIntelligence `motion-graphics-music-video`, `kinetic-reel`) : pour les
  parodies phonk/rap — grille de beat, coupes sur les temps forts, mots synchronisés aux paroles.
- **Photo → vraie profondeur** (VisualxIntelligence `tools/photo-parallax`) : carte de profondeur + calques + caméra
  Three.js — nécessite des modèles téléchargés (non joignables depuis le cloud aujourd'hui).
- **Personnage détouré en vidéo** (Remotion `video-matting`, idée) : séparer Ivan du fond pour poser un titre
  derrière lui — nécessite un modèle de matting et un GPU ; à faire en local un jour.
