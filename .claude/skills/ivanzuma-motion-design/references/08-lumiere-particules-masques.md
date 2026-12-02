# 08 — Lumière, particules, masques, couleur

Sources : iart-ai `color-motion` (palette restreinte, OKLCH, dégradés premium, étalonnage dans l'ordre),
`motion-background` (fonds vivants subtils, boucles sans couture), HyperFrames registre (gloss-sweep, light leaks,
chromatic-aberration-wipe, curtain-reveal, confetti…), Remotion (light leaks, effets, correction couleur — idées),
VisualxIntelligence (`color-grade`, look-dev). Implémentations : `M.particles`, `M.iris/wipe`, sweeps dans `FX.*`.

## 1. Lumière

| Effet | Construction | Usage |
|---|---|---|
| Balayage brillant (gloss) | dégradé `linear-gradient(110–115deg, transparent, rgba(255,255,255,.75–.9), transparent)` qui traverse, **masqué par la forme** de l'objet | logo, joueur, carte : « matière » |
| Halo / contour lumineux | `filter: drop-shadow(0 0 Npx couleur)` doublé (N et 3N) | détourage, mot accentué |
| Rayons | `repeating-conic-gradient` à 15–25 % d'opacité + masque radial, rotation 10–20°/s | fond de carte héroïque |
| Lueur locale | `radial-gradient` couleur → transparent derrière le sujet | séparer sujet et fond |
| Flash d'impact | calque blanc à 50–60 % sur 3 images (0,1 s) | coupe choc (`FX.impact`) |
| Fuite de lumière | 2–3 taches radiales chaudes (orange/magenta, `mix-blend-mode:screen`) qui traversent pendant une coupe en 0,4–0,6 s | transition chaleureuse, souvenir |
| Vignette | radial transparent 38 % → noir 65 % | zoom d'accent (attire au centre) |

## 2. Particules (déterministes)

`M.particles(t, t0, {n, seed, x, y, spread, up, g, life, colors, shape})` → SVG. Graine fixe = même rendu à chaque fois.
- Confettis de célébration : 50–80, couleurs du club, gravité 1500–1800, vie 1,4–1,8 s, rotation.
- Étincelles/poussière : 20–40 cercles petits, gravité faible, sur le premier plan, à 40–70 % d'opacité.
- Jamais de particules en continu pendant une phrase sérieuse ; une gerbe = un événement (but, trophée, victoire).

## 3. Masques

- `clip-path: circle()` (iris), `inset()` (volet), `polygon()` (déchirure, éclair, découpe diagonale d'un duel).
- `mask-image: url(png)` pour limiter un effet à une silhouette ; `mask-image: linear-gradient(#000 78%, transparent)`
  pour fondre un bas de découpe.
- Texte masqué : l'image visible seulement dans les lettres (`background-clip:text` ou SVG `<clipPath>` du texte).
- Rideau (curtain reveal) : deux panneaux qui s'écartent depuis le centre, `M.E.move`, 0,4–0,6 s.
- Masques sur un conteneur, pas sur l'image animée elle-même (le transform de l'image ne décale pas le masque).

## 4. Couleur

- Palette d'une compo : 1 primaire + 1 accent + 2–3 neutres. Contraste par la luminosité, pas en ajoutant des teintes.
- Sur fond sombre, un accent clair et peu saturé « ressort » mieux qu'un accent saturé à fond (qui vibre).
- Transition de couleur : interpoler en OKLCH (`linear-gradient(in oklch, …)`), pas en sRGB (milieux gris/boueux).
- Teinter légèrement les neutres vers la couleur principale (un gris pur à côté d'une couleur paraît détaché).
- Étalonnage dans l'ordre : exposition/balance → contraste → saturation/tons moyens → look. Étalonnage facecam des
  montages existants : `eq=contrast=1.07:saturation=1.12:gamma=1.01` + courbe douce + `unsharp` léger.
- Export : H.264 `yuv420p`, bt709, plage limitée (tv). Une source téléphone HEVC/plage pleine se délave si on ne la
  réencode pas (charlie947 `reel-export`).

## 5. Fonds vivants (texture)

Dégradé « mesh » (3 dégradés radiaux colorés à 50–70 % qui dérivent sur 8–20 s), grain 3–5 % (anti-bandes),
rayons lents. Toujours subtils, contraste bas face au contenu ; vitesse lente = premium, rapide = économiseur d'écran.

## 6. Effets choc (à réserver)

Glitch RGB (3 copies R/G/B décalées de 4–12 px sur 2–4 images), aberration chromatique pendant un whip, écran qui
se fissure, distorsion. Un par vidéo au maximum, sur le mot le plus fort.
