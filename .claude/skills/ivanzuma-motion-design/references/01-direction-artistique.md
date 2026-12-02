# 01 — Direction artistique

Sources fusionnées : iart-ai `motion-art-direction` (langage de motion, personnalités, hiérarchie, retenue),
HyperFrames `look.md` (ligne LOOK, faits vidéo), VisualxIntelligence `motionmaxxing` (« never ship », une croyance par
plan), charlie947 (« premium = un objet qui change de forme »). Adapté au compte Ivanzuma.

## 1. Le langage de motion Ivanzuma (à appliquer par défaut)

On fixe UN choix par ligne et on le garde sur toute la vidéo. Les écarts doivent avoir une raison.

| Propriété | Choix Ivanzuma (défaut) | Pourquoi |
|---|---|---|
| Personnalité | **Énergique** (cinétique + net) : foot, chambrage, hype | Le ton du compte : avis tranchés, humour de supporter |
| Courbe signature | entrée `M.E.enter` = cubic-bezier(0.16, 1, 0.3, 1) ; sortie `M.E.exit` = (0.7, 0, 0.84, 0) | Deux courbes max ; une 3e doit se justifier |
| Unité de temps | 0,25 s (entrées 0,25–0,45 s, gros déplacements 0,5–0,8 s, micro 0,1 s) | Format court, débit rapide |
| Dépassement | 10–30 % sur les pops (logos, VS, tampons) ; 0 % sur les textes à lire et les chiffres sérieux | Le dépassement sur une info grave fait « jouet » |
| Cascade | 60–90 ms entre mots/éléments, total ≤ 500 ms | Lisible sans traîner |
| Intensité | Petites compos au-dessus de la tête ; inserts plein écran ; jamais tout l'écran qui bouge en même temps | Un seul héros |
| Repos | ≥ 0,3 s de netteté après chaque arrivée ; 0,3–0,75 s de silence visuel avant une chute | La virgule dramatique |
| Transitions | 2 à 4 familles par vidéo (voir 05) | Variété sans chaos |

Matrice du ton (iart-ai) : calme/doux = luxe ; calme/net = tech premium ; cinétique/doux = lifestyle joueur ;
**cinétique/net = sport, hype, gaming → Ivanzuma**. Mélanger les cases dans une même vidéo est la 1re cause de
« ça fait incohérent ». Exception assumée : un moment émotionnel (hommage, défaite) peut passer en calme/doux sur 1 plan.

## 2. Hiérarchie : qui a le droit de bouger

| Rang | Quoi | Comment ça bouge |
|---|---|---|
| Héros | La chose dont parle la phrase (le joueur, le score, le verdict) | Le mouvement le plus marqué, calé sur le mot |
| Soutien | Ce qui aide le héros (nom, logo du club, flèche) | Plus petit, plus rapide, arrive après le héros |
| Texture | Fond, lumière, grain, poussière | Subliminal : lent, peu contrasté |

Si deux éléments se disputent l'œil dans la même image, la direction a échoué : en rétrograder un.
« Règle du tiers » (iart-ai) : avec 3 éléments ou plus, au plus un tiers en mouvement actif à la fois ; aucun élément
ne traverse plus d'un tiers du cadre sans étape intermédiaire (changement d'échelle, d'opacité ou keyframe).

## 3. La retenue (ce qu'on n'anime pas)

- Pas d'animation en boucle sur un texte que le spectateur est en train de lire.
- Pas de transition de transition (volet + rotation + fondu en même temps).
- Un seul moment « waouh » par vidéo ; un deuxième annule le premier. Le garder pour la phrase la plus forte.
- Pas d'oscillations décoratives (respiration, flottement, pulsation de lueur) **à la place** d'une vraie info.
  Exception Ivanzuma : la dérive très lente de la facecam et le maintien « bonbon pétillant » des inserts (1–3 %),
  validés par Ivan, restent autorisés.
- Pas de médaillon au-dessus de la tête à chaque phrase (retour Ivan du 2026-12-02 sur « Jorge Jesus » : il a retiré
  les trois). Réserver la zone du haut aux moments où l'info ne peut pas passer autrement.

## 4. Ce qu'on ne livre jamais (adapté de motionmaxxing)

1. Habillage d'interface gratuit : compteurs « 01/05 », noms de scène, timecodes, barres de progression, crochets
   d'angle décoratifs (sauf demande d'Ivan ou référence fournie).
2. Mise en page de diapositive : bloc titre à gauche + image à droite, sur-titre au-dessus d'un titre.
3. La première association d'idée du mot (une fusée pour « décollage », des flammes pour « en feu ») — chercher l'idée
   qui vient du sujet réel (le vrai maillot, la vraie photo, le vrai score).
4. Des chiffres ou citations inventés, un mur de stats, une « slide » de chiffre centré sur fond vide.
5. Un petit objet perdu au milieu d'un grand vide (une carte de 30 % de la largeur sur fond uni pendant 1 s).
6. Le même objet épinglé aux mêmes coordonnées sur 3 plans de suite.
7. Une fin « pied de page web » (logo + slogan + bouton) tenue plus de 1,4 s.
8. Une vidéo qu'on n'a pas regardée.

## 5. La ligne LOOK (quand une vidéo a un univers visuel propre)

Avant le premier plan, écrire en une ligne, avec des nombres : fond, encre, accent (hex), police et graisse, matière
(papier, verre, écran, pelouse), lumière. Sources dans l'ordre : références d'Ivan > univers du sujet (couleurs du
club, maillot, stade) > défaut Ivanzuma. Défaut Ivanzuma : facecam naturelle, accents **jaune #F9EE00 / #FFD400, vert
fluo #26FA0B, cyan #2CF0F5, magenta #FD3BF8** (ceux des sous-titres), titres en Anton, labels en Montserrat 900.

Faits vidéo (HyperFrames) : un dégradé linéaire plein écran sur fond sombre fait des bandes en H.264 → préférer un
dégradé radial, un aplat ou un aplat + lueur locale. Une couleur à 5 % d'opacité disparaît à la compression : 15–25 %
pour l'ambiance, saturation pleine pour le point focal.

## 6. « Premium » = un objet qui devient un autre objet

Le saut de qualité le plus sûr (charlie947) : au lieu de faire disparaître A et apparaître B, **A se transforme en B**
(un médaillon s'ouvre en insert plein écran, une carte se retourne, un logo devient le fond, un panneau se scinde en
deux). Garder un « fantôme » de l'état de départ (contour pointillé, trace) aide l'œil à suivre.

## 7. Une croyance par plan

Pour chaque plan, écrire « Ce plan fait croire au spectateur que ___ ». Si on ne sait pas remplir, couper le plan.
« Montrer, puis dire » : une affirmation en texte est suivie de la preuve en image (la vraie photo, le vrai score).
