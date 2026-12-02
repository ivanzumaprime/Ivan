---
name: ivanzuma-motion-design
description: Skill maître de motion design pour les montages Ivanzuma (facecam foot 9:16). À charger avant toute composition animée - inserts, joueurs détourés, logos 3D, parallaxe, caméra virtuelle, transitions, texte cinétique, lumière, particules, masques, synchro voix/sons, analyse de vidéo de référence et contrôle qualité. Fusionne HyperFrames, charlie947, iart-ai, Remotion et VisualxIntelligence, adapté au moteur seek(t) du dépôt.
---

# Ivanzuma Motion Design — le skill maître

Une composition Ivanzuma est **une page HTML dont chaque image est une fonction pure du temps** (`window.seek(t)`),
rendue image par image par Playwright puis assemblée avec ffmpeg. Ce skill décide **quoi** animer et **comment**,
fournit la boîte à outils (`lib/`), les scripts de rendu, d'assemblage et de contrôle (`scripts/`), et un gabarit (`templates/`).

**Ordre de priorité absolu** : 1) les règles de `CLAUDE.md` à la racine du dépôt et ses « Règles apprises » (elles
priment sur tout ce qui suit) ; 2) les retours d'Ivan sur la vidéo en cours ; 3) ce skill ; 4) les sources externes.

## Les 12 lois (à respecter sans relire les références)

1. **La facecam est le personnage principal.** Elle est visible à la 1re image (aucun fondu depuis le noir), elle ouvre
   et ferme la vidéo. Le motion l'accompagne, ne la remplace pas plus de 3 à 8 s d'affilée.
2. **Chaque animation sert** la compréhension, le rythme ou l'impact. Sinon on ne la met pas. Une seule idée par plan,
   un seul héros par image.
3. **Quelque chose change toutes les 1 à 2 s** (coupe, insert, composition, zoom d'accent, couleur) — mais jamais en
   remplissant avec des oscillations décoratives : le maintien vit par une info qui arrive, pas par un « respir » gratuit.
4. **Calé sur la voix.** Une image arrive sur le mot qui la nomme (joueur, club, score). Le contexte peut précéder de
   ~6 images ; le fait (chiffre, verdict, chute) tombe **sur** le mot, jamais avant.
5. **Arrive vite, se pose longtemps, part net.** Entrée en ease-out à longue traîne (0,25–0,5 s), sortie 40–50 % plus
   courte en ease-in. Jamais de linéaire sauf rotation continue. Ressorts : position/échelle seulement, jamais l'opacité.
6. **Une composition = un mouvement différent** (iris, volet, whip, ressort, flip 3D, coupe sèche + impact, parallaxe…).
   Jamais le même « fondu + glisse vers le haut » partout.
7. **Profondeur** : fond lent (0,1–0,3×), sujet (0,5–0,7×), premier plan rapide (1–1,5×). Logos et cartes en vraie 3D
   (épaisseur, lumière, reflet balayé), joueurs détourés avec halo et ombre.
8. **Transitions avec une cause** : on coupe en plein mouvement, même axe et même sens des deux côtés, vitesse égale.
   2 à 4 familles de transitions par vidéo, pas de fondu enchaîné entre deux mondes.
9. **Images d'illustration lisibles en entier** : zoom d'apparition doux (1–3 %), jamais de visage agrandi ni d'élément
   coupé (règle 2026-11-23). Sous-titres toujours par-dessus.
10. **Zones du cadre 1080×1920** : petites compositions dans la zone libre du haut (y 40–460) ; tête d'Ivan y ≈ 460–1150 ;
    sous-titres centrés vers y ≈ 1170 (preset officiel) ; graphismes du bas sous les sous-titres ; rien d'important dans
    les 250 px du bas (interface TikTok/Reels).
11. **Rien d'inventé** : images, logos, détourages et chiffres viennent d'Ivan (ou d'internet après son accord). Pas d'image,
    de voix ou de visage généré. Un chiffre d'exemple est marqué « exemple ». Habillage façon retransmission seulement avec
    ses références.
12. **On regarde avant de livrer** : planche contact, contrôle mesuré (`scripts/qa.py`), notes P0/P1/P2, corrections.

## Workflow d'un montage avec motion design

1. Relire `CLAUDE.md` (pipeline, règles apprises) et la transcription calée **après coupes**.
2. **Plan de motion** (dans le chat, avant de rendre — règle 2026-11-29) : pour chaque phrase, traitement **A** facecam
   seule / **B** composition par-dessus / **C** insert plein écran, le mot d'ancrage, le timing (lead/sync/wait),
   l'effet choisi et sa transition. Lister les images nécessaires et leurs sources. Attendre la validation d'Ivan.
3. Copier `templates/comp-base.html` → `projects/<date>-<sujet>/comp.html` ; charger `lib/motion.js` et `lib/effects.js`.
4. Construire **le plan le plus difficile d'abord**, rendre 3–5 instants (`scripts/render.js --at`), regarder, corriger.
5. Rendre tout (`render.js --dur … --cam fr/%04d.jpg --workers 4`), sous-titres via `video/subtitles/ivanzuma/`,
   assembler (`scripts/assemble.py` : voix normalisée −14 LUFS + bruitages calés).
6. Contrôle : `scripts/qa.py video.mp4 --expect <durée>` + `scripts/sheet.py --every 0.5` + planche téléphone (`--w 360`)
   + bandes de coupes (`--around <t>`). Notes `t · où · problème → correction`. Corriger P0 puis P1.
7. Envoyer la vidéo. Chaque correction d'Ivan devient une règle datée dans `CLAUDE.md`.

## Carte de chargement progressif (ne lire que ce qui sert au plan en cours)

| Besoin du plan | Lire |
|---|---|
| Choisir le style, le ton, la hiérarchie, ce qu'on n'anime pas | `references/01-direction-artistique.md` |
| Durées, courbes, ressorts, cascades, anticipation | `references/02-timing-easing.md` |
| Où placer quoi en 9:16, calques et profondeur | `references/03-composition-cadrage.md` |
| Caméra virtuelle, parallaxe 2.5D, 3D CSS, logos 3D, Three.js | `references/04-camera-parallaxe-3d.md` |
| Passer d'un plan à l'autre (facecam ↔ insert, insert ↔ insert) | `references/05-transitions.md` |
| Titres, mots choc, tampons, texte cinétique (hors sous-titres) | `references/06-texte-cinetique.md` |
| Joueurs détourés, logos de clubs, cartes, duels | `references/07-joueurs-logos-detourage.md` |
| Lumière, halos, balayages, particules, masques, grain, couleur | `references/08-lumiere-particules-masques.md` |
| Caler sur la voix, la musique, les bruitages | `references/09-synchro-voix-musique-sfx.md` |
| Reproduire une technique vue dans une vidéo de référence | `references/10-reference-video.md` |
| Vérifier, noter, corriger avant d'envoyer | `references/11-controle-qualite.md` |
| Trouver l'effet prêt à l'emploi et son code | `references/12-catalogue-effets.md` |
| Licences et ce qui vient de chaque dépôt | `references/sources.md` |

## Boîte à outils

- `lib/motion.js` → objet `M` : courbes (`M.E.enter/exit/move/pop/bezier/outBack`), `M.spring` (ressort en forme fermée),
  `M.kf` (keyframes), `M.nudge`, `M.stagger`, `M.rng`/`M.noise` (hasard déterministe), `M.shake`, `M.motionBlur`,
  `M.beat`, transitions `M.cutTheCurve / zoomThrough / whip / iris / wipe / dip`, caméra `M.faceDrift`, `M.layerTransform`,
  `M.logo3d / setLogo`, `M.particles`, `M.countUp`, `M.extrude`.
- `lib/effects.js` → objet `FX` : `insert`, `playerCard`, `logoDuel`, `flipCard`, `stamp`, `stat`, `splitPanels`,
  `drawArrow`, `spotlight`, `impact`, `kineticTitle`, + `frameIn/frameOut/idle`. Chaque effet : `FX.x(parent, {t0, t1, …})`
  puis `.update(t)` dans `seek`.
- `scripts/render.js` (rendu parallèle, `--at` pour des instants), `scripts/assemble.py` (images + sous-titres + voix +
  bruitages), `scripts/qa.py` (gates mesurés), `scripts/sheet.py` (planches), `scripts/ref-analyze.py` (vidéo de
  référence), `scripts/selftest.sh` (test complet du skill), `scripts/unit-test.js`.
- `examples/demo/` : démo de 12 s qui utilise 10 effets — à lire pour voir l'assemblage réel.

## Pièges connus du moteur

- Pas de CSS `animation`/`transition`, pas de `setTimeout`, pas de `Math.random` : tout dérive de `t` (sinon les images
  ne se rendent pas ou changent d'un rendu à l'autre).
- Charger les polices avant la 1re image (`window.ready`), sinon l'image 0 sort dans une police de secours.
- `filter: blur()` sur un gros calque coûte cher : le réserver aux transitions (quelques images), le retirer au repos (`''`).
- Un `<img>` en `object-fit:cover` peut couper un élément important : vérifier sur la planche, passer en `contain`
  sur fond flouté de la même image si besoin.
- Les fichiers d'Ivan peuvent être en RGBA (détourés) ou RGB : tester `PIL.Image.open(f).mode` avant de choisir l'effet.
- Le détourage automatique (rembg, modèles HF) n'est pas joignable depuis l'environnement cloud : demander les PNG
  détourés à Ivan, ou utiliser un découpage géométrique (cercle, carte) qui n'en a pas besoin.
