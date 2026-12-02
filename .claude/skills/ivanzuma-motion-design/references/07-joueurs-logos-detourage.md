# 07 — Joueurs détourés, logos, cartes, duels

Sources : iart-ai `logo-animation` (une technique par logo, durées, respect de la géométrie), charlie947
(`title-sequence-3d` : logos qui remplissent leur carte, vrais fichiers ; `motion-effects` : spring stack, image
reveal), HyperFrames registre (`badge-pop`, `focus-rack`, `card-resize`…), montages Ivanzuma validés (OM–Levski :
logos 3D, détourages, parallaxe). Implémentations : `FX.playerCard`, `FX.logoDuel`, `FX.flipCard`, `M.logo3d`.

## 1. Joueurs détourés

**D'où viennent les détourages** : PNG transparents fournis par Ivan (vérifier `mode == 'RGBA'` et que les bords sont
propres sur fond noir ET blanc). Le détourage automatique (rembg, modèles HF) n'est pas joignable depuis le cloud :
demander le PNG, ou utiliser une forme (cercle, carte) qui n'en a pas besoin. Jamais de joueur généré par IA.

**Recette « carte joueur »** (`FX.playerCard`) :
1. Fond : la photo d'origine floutée 18 px et assombrie, ou un dégradé radial aux couleurs du club ; rayons lents.
2. Joueur : entre par le bas sur un ressort (zeta 0,6), échelle 0,9 → 1 ; anticipation possible (recul de 15 px).
3. Contour lumineux : `drop-shadow(0 0 6–10px #fff)` ×2 + ombre portée `0 30px 40px rgba(0,0,0,.6)`.
4. Balayage de lumière masqué par la silhouette (`mask:url(player.png)`) qui traverse en 0,7 s.
5. Nom en Anton qui se resserre (interlettrage 30 → 2 px) 0,25 s après le joueur.
6. Particules (confettis/étincelles) seulement si c'est un moment de gloire (but, trophée).
7. Sortie : flou vers le haut (`blurUp`) ou whip dans le sens du courant.

**Autres usages** : joueur qui « sort » de la photo (parallaxe 2.5D, 04 §3) ; joueur devant un titre géant (titre
entre le fond et le détourage) ; écho/traînée (3–4 copies décalées à opacité décroissante derrière le joueur pendant
un déplacement rapide) ; duel (deux joueurs face à face, éclair au centre).

## 2. Logos de clubs

- **Toujours le vrai fichier** fourni (jamais redessiné de mémoire). Respecter la géométrie : échelle, rotation 3D,
  fondu oui ; écrasement/cisaillement/recoloriage non.
- **Une technique par logo** : 3D par épaisseur (`M.logo3d`) · révélation par masque (volet, iris) · construction par
  pièces (si le SVG a des groupes) · tracé du contour (`stroke-dashoffset` 1 → 0 avec `pathLength="1"`).
- Révélation 0,8–2,5 s pour un logo héros ; 0,35–0,5 s pour un logo de soutien (au-dessus de la tête).
- Le reflet balayé (`sheen`) part 0,2 s après l'arrivée et traverse en 0,6–0,9 s : c'est lui qui fait « matière ».
- Logo sur une photo claire : le poser sur une pastille sombre arrondie (sinon il disparaît).
- Si le son a un accent (impact), le logo se fige à pleine échelle **sur** ce pic.

## 3. Duel / affiche de match (`FX.logoDuel`)

Logo A entre de la gauche en rotation Y −90 → 0 avec dépassement, logo B de la droite 0,3–0,4 s après (sur le mot
qui le nomme), « VS » claque au centre avec une secousse 0,12 s après le second. Sortie : les deux s'écartent vers
leurs bords. Placement : zone du haut, y ≈ 120. Score ou bandeau de retransmission : **seulement avec les références
d'Ivan** (règle 2026-11-29).

## 4. Cartes

- **Carte 3D qui se retourne** (`FX.flipCard`) : avant = situation A, arrière = situation B (« il veut faire le
  Mourinho » : Jesus → Mourinho). Retournement 0,32 s `inOut`, étiquette qui arrive après.
- **Pile de cartes en ressort** (charlie947 spring stack) : 3 cartes (3 joueurs, 3 trophées) en éventail, chacune avec
  son amortissement (la carte du dessus dépasse le plus), décalages 0,05 / 0,1 s.
- **Carte qui grandit en plein écran** (objet → monde, 05 §2) : la carte part de sa vraie position et taille.
- Contour et rayons arrondis cohérents sur toute la vidéo (même rayon, même épaisseur de bord).

## 5. Photo d'équipe : désigner quelqu'un

`FX.spotlight` (le reste s'assombrit à 70 %, anneau jaune autour du joueur) + `FX.drawArrow` (flèche courbe qui se
dessine en 0,45 s, avec une ombre noire pour se détacher). Le projecteur arrive 6 images avant le mot (lead), la
flèche se termine sur le nom.

## 6. Avertissement de goût (retour Ivan 2026-12-02)

Les médaillons et têtes découpées posés **au-dessus de la tête d'Ivan** ont été retirés sur « Jorge Jesus ». Les
utiliser seulement quand l'info est vraiment nouvelle et utile (un logo que le spectateur ne connaît pas, un duel),
pas pour illustrer un nom déjà dit et déjà sous-titré.
