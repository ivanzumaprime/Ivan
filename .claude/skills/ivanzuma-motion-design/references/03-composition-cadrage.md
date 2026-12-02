# 03 — Composition et cadrage 9:16 (facecam Ivanzuma)

Sources : iart-ai `shot-composition` (grilles, point focal, couches et parallaxe, zones sûres), charlie947 `reel-export`
(zones sûres Reels/TikTok), talking-head-b-roll (traitements A/B/C, boîte visage), règles apprises de `CLAUDE.md`.

## 1. La carte du cadre 1080 × 1920

```
y    0 ┌───────────────────────────┐
       │  marge plateforme (≈40)   │
   40  │  ZONE LIBRE DU HAUT        │  petites compos : médaillon, logos + VS, chiffre, flip, tampon
       │  (au-dessus de la tête)    │  (règle 2026-12-01) — sans en abuser (règle 2026-12-02)
  460  ├───────────────────────────┤
       │  TÊTE D'IVAN  (≈ 460–1150) │  rien ne se pose sur le visage (sauf insert plein écran C)
       │  centre visage ≈ (525, 760)│
 1150  ├───────────────────────────┤
       │  SOUS-TITRES centre ≈ 1170 │  preset officiel (video/subtitles/ivanzuma), 1–2 lignes
 1290  ├───────────────────────────┤
       │  graphismes du bas         │  cartes, bulles, barres : SOUS les sous-titres
 1670  ├───────────────────────────┤
       │  interface TikTok/Reels    │  ni texte ni logo important ; 120 px de droite aussi à éviter
 1920  └───────────────────────────┘
```

Vérifier la position réelle de la tête sur 2–3 images du rush (elle varie selon la prise) et la recadrer
**au centre horizontal** (règle Ivan 2026-12-02) : `M.faceDrift(t, {face: [x, y] mesurés, target: [540, y]})`.

## 2. Les trois traitements (talking-head-b-roll, adapté)

| Traitement | Quand | Durée |
|---|---|---|
| **A — facecam seule** | ouverture, avis perso, émotion, chambrage face caméra, conclusion | ≤ 8 s d'affilée |
| **B — composition par-dessus** | une chose concrète à voir pendant qu'Ivan reste intéressant à regarder : nom, logo, chiffre, flèche | 0,8–2,5 s |
| **C — insert plein écran** | ce qui se montre mieux qu'il ne se dit : photo du joueur, score, comparaison, citation, 3 éléments ou + | 1–3 s (jusqu'à 8 s) |

Rythme : ouvrir et fermer en A ; revenir à A entre deux C ; préférer moins de traitements mais plus clairs.
Environ la moitié de la vidéo en B + C (règle du compte).

## 3. Point focal et hiérarchie

- Un seul point focal par image. Ordre de lecture : taille > contraste > couleur > position.
- Tiers : en plein écran, placer le sujet sur une ligne de tiers ou au centre si c'est une confrontation symétrique (VS).
- L'espace négatif est un élément actif : un joueur détouré a besoin d'air autour de lui.
- Le texte d'un insert ne doit pas être caché par les sous-titres : décaler l'image (`object-position`) ou réduire
  la compo plutôt que déplacer les sous-titres.

## 4. Profondeur : trois plans et parallaxe

| Plan | Couche de mouvement | Vitesse de parallaxe | Netteté | Exemples |
|---|---|---|---|---|
| Arrière-plan | ambiante | 0,1–0,3× | basse, souvent floutée/désaturée | stade, photo floutée, rayons, dégradé |
| Plan moyen | secondaire | 0,5–0,7× | moyenne | logo du club, carte, terrain |
| Premier plan | primaire | 1,0–1,5× | nette sur le sujet ; les objets qui passent devant floutent | joueur détouré, ballon, confettis |

Un plan où toutes les couches glissent à la même vitesse = « le gabarit a bougé ». `M.layerTransform(cam, z)` applique
la parallaxe à partir d'une caméra unique (voir 04).

## 5. Entrées et sorties qui ont un sens

- Le contenu nouveau arrive dans le sens de lecture (de droite ou d'en bas) ; un retour en arrière inverse le sens.
- « Creuser » une idée = pousser vers l'avant (zoom) ; « une conclusion qui s'élève » = vers le haut.
- Choisir UN sens dominant pour la vidéo (le « courant », HyperFrames : gauche par défaut) et ne pas faire de ping-pong
  (gauche puis droite puis gauche) sans cause visible (impact, coup de pied, clic).
- Un élément entre et sort par le bord le plus proche.

## 6. Insert plein écran : garder l'image lisible

- Image 9:16 fournie (941×1672 ou 1080×1920) : plein cadre en `cover`, vérifier que rien d'important n'est coupé.
- Image paysage : fond = la même image floutée et assombrie (`blur 18–30px`, `brightness .5`), image nette en `contain`
  par-dessus avec une légère ombre — jamais un recadrage qui coupe un visage.
- Logos/PNG détourés : sur fond travaillé (rayons, dégradé radial aux couleurs du club), jamais sur vide uni.
