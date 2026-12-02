# 02 — Timing, courbes, fluidité

Sources : HyperFrames `motion.md` (mesures sur les films officiels : vitesses, flou, sorties, cascades, grille de beat),
iart-ai `animation-principles` (3 piliers, 3 couches, courbes nommées, 12 principes, règle du tiers),
VisualxIntelligence `motion-design-principles` (LottieFiles : durées selon la distance, entrée > sortie),
motion-doctrine HyperFrames (pas d'élastique, virgule dramatique). Valeurs en secondes à 30 i/s.

## 1. Avant tout nombre : 3 piliers, 3 couches

- **Intention** (que doit ressentir le spectateur ?) → choisit la courbe et l'amplitude.
- **Micro-histoire** (préparation → action → résolution) → choisit l'ordre d'entrée.
- **Crédibilité** (poids, suivi, arcs) → anticipation, chevauchement.
- Trois couches simultanées : **primaire** (ce que l'œil suit), **secondaire** (ce qui réagit : ombre, nom qui se pose
  après), **ambiante** (fond). Un plan où seule la couche primaire bouge paraît plat.

## 2. Courbes selon le rôle (la plus grosse différence entre « fait main » et « généré »)

| Rôle | Courbe | `lib/motion.js` |
|---|---|---|
| Arrivée (texte, carte, image) | longue traîne : expo.out / power4.out / bezier(0.16,1,0.3,1) | `M.E.enter`, `M.E.outExpo`, `M.E.outQuart` |
| Sortie, zoom qui traverse | accélère et part : power3.in / bezier(0.7,0,0.84,0) | `M.E.exit`, `M.E.inCubic`, `M.E.inExpo` |
| Mouvement qui reste à l'écran, caméra, inondation de couleur | symétrique : power2.inOut / bezier(0.65,0,0.35,1) | `M.E.move`, `M.E.inOutCubic` |
| Pop de marque (logo, VS, badge) | léger dépassement : back.out(1.4–1.7) / bezier(0.34,1.56,0.64,1) | `M.E.outBack(1.6)`, `M.E.pop` |
| Rotation continue, progression | linéaire (seul cas) | `M.E.linear` |

Interdits : `bounce.out`, `elastic.out` (font cartoon/gabarit). Le même `power2.out` à 0,5 s sur tout = film « généré ».

**Ressorts** (`M.spring(t, {zeta, freq})`, calculables à n'importe quel t) : zeta 1 = sans rebond ; 0,7–0,85 premium ;
0,4–0,6 joueur ; < 0,3 cartoon. Position et échelle peuvent rebondir, **jamais l'opacité ni la couleur**. Un seul
ressort bien visible par vidéo (motionmaxxing). Les ressorts conviennent aux objets « physiques » (carte qui tombe,
joueur qui saute dans le cadre), les courbes aux enchaînements calés sur la voix.

## 3. Durées

| Élément | Durée |
|---|---|
| Micro (badge, tick, flash) | 0,10–0,20 |
| Arrivée d'un texte / d'une petite compo | 0,25–0,45 |
| Insert plein écran, carte héroïque | 0,35–0,8 |
| Mouvement de caméra virtuelle | 0,8–2,0 |
| Mouvement rapide (whip, zoom-through) | 0,15–0,4, avec flou de mouvement à son pic |

- La distance allonge la durée : 100 px = base, 200 px = ×1,3, 400 px = ×1,6 (vitesse perçue constante).
- **Sortie 40–50 % plus courte que l'entrée** ; la sortie est un seul geste (jamais glisse-arrêt-repart).
- Entrées trop sèches = « bug » ; ralentir l'ensemble d'environ 10 % corrige souvent un film qui paraît saccadé.
- Flou de mouvement au pic de vitesse : 6–12 px sur un élément de la taille d'un texte, 15–20 px plein cadre,
  horizontal seulement pour un mouvement horizontal (`M.motionBlur(f, t)` le calcule depuis la vitesse réelle).

## 4. Chevauchement, cascade, rythme

- L'élément suivant démarre quand le précédent est à 30–50 % : tout en séquence = robot, tout ensemble = bon marché.
- Cascades : lettres 1 image d'écart, mots 60–120 ms, éléments de liste 40–80 ms ; total ≤ 500–700 ms sinon réduire l'écart
  ou cascader par distance depuis un point focal.
- Cascade « cascade d'eau » (HyperFrames) : écarts qui rétrécissent (`M.stagger(i, 0.05, 0.84)`), le dernier claque.
- Poids : élément lourd = plus de distance et plus de temps ; ponctuation et petits mots = courts et secs.
- **Virgule dramatique** : 0,3–0,75 s de calme entre l'action et son résultat (avant le score final, avant le verdict).
- **Nudge** (glissé de groupe pour faire de la place) : lent 20 % / rapide linéaire 18 % / longue traîne 62 % → `M.nudge(k)`.

## 5. Les 12 principes, appliqués au motion foot

| Principe | Application Ivanzuma |
|---|---|
| Écrasement-étirement | Un tampon qui claque s'écrase de 3–5 % à l'impact ; jamais sur un logo de club (géométrie de marque) |
| Anticipation | Un joueur détouré recule de 10–20 px (60–120 ms) avant de jaillir |
| Mise en scène | Une seule idée lisible par image ; le reste est assombri ou flou |
| Image clé / continu | Toujours en keyframes (`M.kf`) ou fonctions de `t`, jamais d'animation CSS |
| Suivi, chevauchement | Le nom se pose 40–80 ms après la carte ; l'ombre après le joueur |
| Ralenti en début/fin | Courbes du §2 |
| Arcs | Une flèche tactique est une courbe (Bézier), pas un segment ; un objet lancé suit une parabole (`M.particles` a la gravité) |
| Action secondaire | Les rayons du fond tournent lentement pendant que le joueur entre |
| Timing | §3 |
| Exagération | Réservée au verdict/chute de la vidéo |
| Dessin solide | Logos en 3D par épaisseur (`M.logo3d`), pas de logo plat qui tourne |
| Charisme | Le joueur héros est plus grand, plus éclairé, plus net que tout le reste |

## 6. Diagnostic rapide

| Ça fait… | Cause probable | Correction |
|---|---|---|
| Raide, robotique | linéaire ou courbe symétrique sur une entrée | `M.E.enter` |
| Mou, flottant | trop long ou traîne trop douce | −30 % de durée, courbe plus marquée |
| Bon marché | tout apparaît d'un coup, même durée pour tout | cascade + durées selon la taille |
| Mécanique malgré les courbes | pas d'anticipation ni de suivi, trajectoires droites | arcs + chevauchement |
| « Diaporama » | chaque plan entre pareil, fondus entre plans | une entrée différente par compo, entrer par un objet à l'écran |
| Titres qui « bougent » | ils continuent à grossir/glisser après arrivée | une fois posé, un titre est immobile ; le mouvement passe ailleurs |
