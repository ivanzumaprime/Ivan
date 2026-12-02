# Sources, licences et attributions

Le skill est une **synthèse réécrite en français** : les règles, valeurs et recettes des dépôts ci-dessous ont été
sélectionnées, fusionnées, adaptées au moteur `seek(t)` et aux règles Ivanzuma. Aucun fichier source n'a été copié
tel quel ; le code de `lib/` et `scripts/` est écrit pour ce dépôt. Les valeurs numériques reprises (durées, courbes,
amplitudes) sont créditées dans l'en-tête de chaque référence. Dépôts consultés le 2 décembre 2026.

| Dépôt | Commit | Licence | Ce qui a été repris (idées, valeurs, méthodes) |
|---|---|---|---|
| [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes) — guide `docs/guides/motion-graphics.mdx`, `skills/hyperframes/references/{motion,look,review,sound}.md`, `.claude/skills/{motion-doctrine,cut-the-curve}` | `0940201` | Apache-2.0 © HeyGen | Craft du mouvement mesuré (durées, flou, sorties, cascades, grille de beat), transitions avec une cause, loi du vecteur et signe du Z, catalogue cut-the-curve / zoom-through / cascade / rack-focus / nudge, bannissement des oscillations, virgule dramatique, revue P0/P1/P2, sons avec une cause et niveaux, ligne LOOK et faits vidéo |
| [charlie947/motion-graphics-skills](https://github.com/charlie947/motion-graphics-skills) — `motion-effects` (16 recettes), `title-sequence-3d`, `reference-to-motion`, `reel-export`, `motion-brief-writer` | `229022e` | MIT © 2026 Charlie Hills | « Premium = un objet qui change de forme », fantôme de l'état de départ, horloge unique `seek`, contrôle à instants nommés, chart morph, spring stack, masked/elastic type, générique 3D, zones sûres Reels, export H.264 bt709 plage limitée, ne jamais inventer un chiffre |
| [iart-ai/motion-design-skills](https://github.com/iart-ai/motion-design-skills) — `animation-principles`, `motion-art-direction`, `shot-composition`, `beat-sync-editing`, `color-motion`, `motion-background`, `logo-animation` | `b85e50c` | MIT © 2026 iart.ai | 3 piliers / 3 couches, courbes nommées, règle du tiers, 12 principes chiffrés, langage de motion et personnalités, hiérarchie héros/soutien/texture, retenue, parallaxe par profondeur, langage caméra, BPM → images, arc de rythme, rampes, OKLCH, dégradés premium, une technique par logo |
| [remotion-dev/skills](https://github.com/remotion-dev/skills) — `remotion-best-practices` | `10b5cd0` | **Aucun fichier de licence** → consulté en lecture seule, rien copié | Idées seulement : animation pilotée par l'image courante (pas de CSS animation), interpolation bornée, transformations individuelles, light leaks, video matting (titre derrière le sujet), contrôles visuels |
| [VisualxIntelligence/motion-tools-and-skills](https://github.com/VisualxIntelligence/motion-tools-and-skills) | `e26528d` | MIT (dépôt) ; chaque dossier garde sa licence d'origine | voir ci-dessous |
| ↳ `skills/talking-head-b-roll` (de iart-ai/b-roll-skills) | — | MIT © 2026 iart.ai | Traitements A/B/C, boîte visage, timing lead / sync / wait avec 6 images d'avance |
| ↳ `skills/motionmaxxing` (de Tejashmakwana/motionmaxxing) | — | Apache-2.0 | Liste « never ship », lois de craft (une croyance par plan, couper en mouvement, arriver surdimensionné, une seule horloge), gates calculés |
| ↳ `skills/motion-design-principles` (de LottieFiles/motion-design-skill) | — | MIT © 2025 LottieFiles | Durée selon la distance, entrée > sortie, budget de cascade ≤ 500 ms |
| ↳ `skills/kinetic-type-vault` (de arla6ka/design.how) | — | MIT © 2026 Arlan Marat | Inventaire d'effets typographiques, distinction étapes FIXES / valeurs VARIABLES |
| ↳ `skills/video-production-skills` | — | MIT © 2026 Video Production Skills contributors | Méthode d'étude d'une vidéo de référence (observer → méthode → appliquer → bilan) |
| ↳ `docs/techniques.md`, `tools/photo-parallax` | — | MIT (écrits du dépôt) | Image = fonction pure du temps, rendu parallèle, l'agent regarde ses images, juge séparé, son placé par son pic, notes de look-dev Three.js, pipeline photo → profondeur (décrit, non intégré) |

**Remarques de licence**
- MIT et Apache-2.0 autorisent la réutilisation et la modification avec attribution ; cette page tient lieu d'avis
  d'attribution. Si un jour un fichier est copié tel quel depuis l'un de ces dépôts, copier aussi son fichier LICENSE
  à côté et le mentionner ici.
- `remotion-dev/skills` n'a pas de licence : ne rien en copier. Remotion (la bibliothèque) a sa propre licence
  (gratuite pour les particuliers et petites structures, payante au-delà) — ce skill n'en dépend pas.
- Aucune dépendance installée : `lib/` est en JavaScript pur ; les scripts utilisent Playwright, ffmpeg, Python 3,
  NumPy et Pillow, déjà utilisés par les montages du dépôt.
- Hors licence logicielle : la police **Milker** des sous-titres (usage personnel gratuit, licence commerciale pour
  les vidéos monétisées — voir `video/subtitles/ivanzuma/README.md`).
