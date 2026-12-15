# Sous-titres « musique » — style karaoké (clips chantés d'Ivan)

Créé le 2026-12-15 pour le clip « Jason » (demande d'Ivan : « d'autres sous-titres adaptés pour de la musique »).
Le style Ivanzuma (`../ivanzuma/`) reste celui des vidéos parlées ; celui-ci sert aux musiques.

- **Police** : Luckiest Guy (`fonts/LuckiestGuy-Regular.ttf`, licence Apache 2.0 : usage commercial libre). Tous les
  accents français et le « Œ » sont dans la police.
- **Principe karaoké** : une page = une phrase chantée sur 1 ou 2 lignes, affichée en entier dès son début ; chaque mot
  se **remplit de couleur de gauche à droite pendant qu'il est chanté** (jaune par défaut), avec un petit rebond à l'attaque.
- **Couleurs** : jaune `#FFD447` (mots chantés), cyan `#3FE6FF` (personnes : JASON, SŒUR, objet clé), rose `#FF4FB8`
  (chute / mot fort : RÉSONNE, PERSONNE, BACON). Avant d'être chantés, les mots sont blancs.
- **Habillage** : contour noir épais arrondi, ombre dure décalée vers le bas (dessin animé), halo sombre doux.
- **Rythme** : le bloc « tape » sur chaque kick de la musique (+2,2 %), légère inclinaison alternée (±1,4°) d'une page à l'autre ;
  entrée par le bas en 0,18 s, sortie vers le haut en 0,12 s.
- **Position** : centre du bloc à y ≈ 1250 px sur 1920 ; `big` agrandit une ligne (mot final, nom).
- **Données** : `lyrics.js` du projet (`[mot, début, fin, couleur?]`, temps sur la musique) + liste `KICKS`.
- **Moteur** : fonction `lyrics(t)` de `projects/2026-12-15-jason-musique/comp2.html` (canvas 2D, rendu dans la composition).
