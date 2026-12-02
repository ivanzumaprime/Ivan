# 06 — Texte cinétique (titres, mots choc, tampons)

**Les sous-titres ne sont pas ici.** Ils suivent exclusivement le preset officiel `video/subtitles/ivanzuma/`
(police Milker, groupes de 1–2 mots, halo NOIR sur tous les mots — règles 2026-12-02). Ce fichier concerne le texte
de motion design : titre d'accroche, mot choc, tampon, chiffre, étiquette de nom.

Sources : HyperFrames `motion.md` (entrées de titres mesurées, tenue de lecture, tailles), VisualxIntelligence
`kinetic-type-vault` (39 effets typo, catalogue d'idées), motionmaxxing (rythme des mots), charlie947 (masked/elastic
type), iart-ai. Implémentations : `FX.kineticTitle`, `FX.stamp`, `FX.stat`, `M.extrude`.

## 1. Règles

- Un titre posé est **immobile** ; le mouvement passe à l'élément suivant, à la caméra ou au fond.
- Tenue de lecture : 0,5 s + 0,3 s par mot ; 1–2 mots de chapitre : 0,4 s. Sortie flou + fondu en 0,13–0,25 s.
- Taille : 4–9 % de la hauteur (77–170 px en 1920) ; un mot héros peut occuper 60–90 % de la largeur. Jamais < 2,6 %
  du petit côté (28 px) : illisible sur téléphone.
- Un seul mot accentué en couleur, et la couleur a un sens (jaune = verdict/chiffre, vert = positif, rouge = négatif).
- Pas de titre tapé lettre à lettre avec curseur (cliché), sauf pour imiter un vrai champ de saisie.
- Pas de titre d'accroche si une composition arrive dans les 2 premières secondes (règle 2026-12-01).
- Polices locales : **Anton** (titres condensés), **Montserrat 900** (étiquettes). Vérifier `fc-list` avant d'en
  utiliser une autre ; une police non chargée = image 0 dans la police de secours.

## 2. Entrées de titre (en varier dans une même vidéo)

| Entrée | Réglage | `FX.kineticTitle` |
|---|---|---|
| Mot par mot flou → net | flou 6–10 px → 0, opacité 0 → 1 en 0,13 s, 67–90 ms d'écart, sans translation | `enter:'blur'` |
| Claque (slam) | échelle 2,2 → 1 en 0,2 s `enter`, + secousse légère | `enter:'slam'` |
| Ligne entière qui se nettoie | flou 8 → 0 en 0,13–0,2 s | une seule ligne, gap 0 |
| Lettre par lettre (nom propre) | 0,1 s d'écart, opacité 0,3 → 1 + léger flou | découper en lettres |
| Derrière le sujet | titre entre le fond et le détourage du joueur | calque titre sous `FX.playerCard .pl` |
| Machine à sous | un mot roule entre plusieurs options (~0,1 s par cran) puis se fige | rouleau vertical masqué |
| Masqué par une image | l'image monte dans les lettres (contour → plein) avec une ligne repère | `background-clip:text` ou `mask` |
| Élastique | lettres qui s'étirent sur une ligne de base fixe, la lettre centrale culmine | `scaleY` par lettre, `M.stagger` depuis le centre |

## 3. Mot choc / tampon (verdict)

`FX.stamp` : arrive surdimensionné (×2,4 → 1 en 0,11 s), légère rotation (−6 à −12°), secousse 0,35 s, texture de
tampon (masque radial). Couleurs : rouge `#ff2a2a` (négatif), vert `#26fa0b` (validé). Un par vidéo maximum.
Les objets qui arrivent « de trop gros » (×2–3,5) et décélèrent paraissent plus puissants que ceux qui « poussent
depuis zéro » (motionmaxxing : rien ne grandit depuis zéro, sauf intention).

## 4. Chiffres

`FX.stat` : le chiffre roule (`outExpo`) et **se pose sur le mot prononcé** (timing « sync », voir 09) ; un petit pop
(+12 %) et le passage à la couleur d'accent au moment où il se pose ; l'étiquette arrive juste après. Chiffre rond pour
une affirmation, chiffre exact pour une donnée. Uniquement des chiffres donnés par Ivan ; sinon « EXEMPLE ».

## 5. Idées issues du kinetic-type-vault (à adapter, pas à copier)

Réservoir pour des vidéos spéciales (intro de série, parodie, annonce) : empilement sur tambour (stack), mots qui
roulent derrière du verre (roll), dissolution en pixels (pixel-scan), glitch RGB (glitch-word), encre qui inonde
(ink-flood), lueur chromatique (chroma-glow), éclatement (loud-burst), tampons (stamp-type), lettres qui balancent
(swing-type). Chaque effet du vault distingue des étapes FIXES (ce qui le fait marcher) et des valeurs VARIABLES
(mots, couleurs, timing) : garder les fixes, changer les variables. Les modèles sont en React/three.js : en reprendre
la logique de dessin dans une fonction de `t`, jamais l'horloge temps réel.

## 6. Étiquette de nom (sous un joueur, sous un logo)

Pastille blanche arrondie, Montserrat 900 48 px encre `#0d1424`, `skewX(-8deg)`, ombre douce ; arrive 50–80 ms après
l'objet qu'elle nomme (suivi), glisse de 20–60 px. À utiliser avec parcimonie (Ivan a retiré l'étiquette
« JORGE JESUS » sur la vidéo du 2026-12-02 : le nom était déjà dans les sous-titres).
