# Sous-titres Ivanzuma — consigne de montage pour Claude

Utilise cette consigne à chaque montage Ivanzuma pour lequel je demande ce style de sous-titres. La vidéo de référence est `copy_ADEC39EE-43FD-421A-BD96-5E4782DC36BC.mp4`. Elle dure environ 20,6 secondes et a été exportée en 512 × 910 à 30 i/s. Si elle est jointe au projet, compare ton résultat à ses images. Reproduis uniquement le traitement des sous-titres et applique-le sur le nouveau montage en surimpression transparente.

## Texte et synchronisation

1. Transcris la voix française du montage final et repère les débuts de mots sur la piste audio **après** les coupes. Corrige l’orthographe et garde les expressions prononcées, leur ordre et les accents, y compris en majuscules. Le texte de la référence sert seulement à la comparaison visuelle.
2. Découpe en petits groupes d’un ou deux mots le plus souvent, trois si ça tient naturellement. Choisis une ligne ou deux lignes selon le débit, l’accent oral et la largeur. Dans la référence, les groupes visibles durent souvent autour de 0,25 à 0,60 s. Utilise la voix comme repère et laisse le texte disparaître pendant les vraies pauses.
3. Sur une ligne, fais apparaître le groupe ensemble dans la plupart des cas. Sur deux lignes, centre chaque ligne et garde la première à sa position finale pendant que la seconde apparaît. Déclenche cette seconde ligne au début de son premier mot. Dans la référence, elle débute souvent 2 à 5 images après la première. Garde le bloc lisible jusqu’à sa sortie, avec une seule couleur d’accent sur les groupes qui en ont besoin. La majorité des mots restent blancs.

## Réglages visuels

Les dimensions ci-dessous sont données pour du 1080 × 1920. Multiplie les valeurs horizontales par largeur / 1080 et les valeurs verticales par hauteur / 1920.

| Réglage | Cible |
| --- | --- |
| Police | Montserrat Black 900 comme point de départ. Le nom exact de la police n’est pas identifiable sur le MP4. Si le projet contient déjà la police de référence, utilise-la. Sinon vérifie les formes du R, du O et du S et la largeur des mots sur un rendu. Montserrat ExtraBold 800 est une variante à tester si le tracé paraît trop lourd. |
| Casse et taille | Capitales, sans empattement, très grasses. Commence à 82 px. Vise une hauteur d’encre de 55 à 63 px pour une capitale sans accent. Garde les lettres presque jointes, avec un interlettrage initial autour de −1 px, et des espaces entre mots nets. |
| Position | Centre apparent du bloc à x = 52,2 % et y = 61 % depuis le haut. En 1080 × 1920, cela donne environ (564, 1170). Sur deux lignes, aligne chaque ligne sur le même axe horizontal. Si le cadrage d’une nouvelle facecam l’exige, décale le bloc juste assez pour dégager le visage ou l’insert. |
| Interligne et largeur | Environ 73 à 78 px de ligne de base à ligne de base. Vise une largeur maximale autour de 72 % du cadre au repos. Passe à deux lignes si le groupe déborde. |
| Remplissage | Couleur plate par mot. Blanc `#FFFFFF`. Accents mesurés dans les lettres du MP4, à prendre comme cibles visuelles. Vert fluo `#26FA0B`, cyan `#2CF0F5`, menthe `#39EDBB`, jaune `#F9EE00`, magenta `#FD3BF8`. Accentue ponctuellement un nom ou un mot porteur. |
| Trait | Contour noir `#000000` franc, environ 4 à 6 px visibles **à l’extérieur** des lettres. Si le moteur ne propose qu’un trait centré, commence à 8–12 px et dessine le remplissage net par-dessus. |
| Ombre | Noir doux, serré autour des lettres. Point de départ pour le rendu à 1080 px de large, décalage (0, 3 px), flou 9 px, opacité 65 %. |
| Halo | Pour chaque mot, ajoute derrière le trait et l’ombre un halo diffus **noir pour tous les mots**, blancs comme en couleur (`haloColor` dans `preset.js`, demande d’Ivan du 2026-12-02). Pars sur deux copies colorées floutées, une à 22 px vers 30 % d’opacité et une à 52 px vers 22 % d’opacité. Ajuste après comparaison sur noir. Le halo s’étale largement et reste doux. Le cœur des lettres reste net et opaque. |

Superpose dans cet ordre du fond vers l’avant. Halo coloré, ombre noire, trait noir, remplissage. Garde l’arrière-plan transparent dans le montage. Le noir de la vidéo de référence sert à observer l’habillage.

## Animation

- **Entrée du groupe, environ 1 à 3 images à 30 i/s (33 à 100 ms).** Fais apparaître le groupe près de son ancrage avec une déformation courte et un flou surtout **horizontal**. Pour un point de départ, règle l’échelle X à 75–90 %, l’échelle Y à 85–100 % et le flou horizontal à 12–26 px à 1080, puis reviens rapidement à 100 % et à un texte net. Garde les déplacements latéraux discrets. Certaines entrées de groupes très courts sont plus comprimées.
- **Deuxième ligne.** Fais-la apparaître à son repère audio avec un léger fondu et un mouvement vers le bas. Pars environ 10–22 px au-dessus de sa position finale, puis stabilise-la en 2 à 4 images. Les deux lignes gardent des positions finales fixes pendant que le groupe se lit.
- **Maintien.** Laisse une phase nette et stable. Une légère inclinaison passagère peut accompagner les transitions, autour de 1–2° à titre de réglage. Le mouvement concerne la couche de texte.
- **Sortie du groupe, environ 1 à 3 images à 30 i/s.** Reprends le flou directionnel avec un léger étirement horizontal ou un écrasement vertical, puis coupe. Pour un départ, teste une échelle X de 104–110 %, une échelle Y de 80–95 % et un flou horizontal de 12–26 px. Certaines bascules sont franches. Évite les fondus longs et le surlignage karaoké permanent.
- Si l’outil ne propose aucun flou directionnel, simule-le pendant la transition avec quelques copies semi-transparentes décalées uniquement sur X, ou via plusieurs échantillons de la couche de texte. Fais revenir immédiatement le rendu à une seule image nette au repos. Exprime les durées en millisecondes pour conserver le rythme si la cadence du projet change.

## Contrôle avant de traiter la vidéo entière

Rends 4 à 5 secondes de test avec un groupe blanc, un groupe accentué sur une ligne et un groupe à deux lignes. Vérifie le résultat sur noir pour comparer le halo, puis sur la facecam pour contrôler le contraste et la position. Si la référence est disponible, compare ces images à 30 i/s :

| Repère | Ce qu’il faut retrouver |
| --- | --- |
| 0,20 → 0,40 s | `LE` entre à 0,20 s. `FILS` commence vers 0,30 s et se stabilise vers 0,40 s, en dessous. |
| 0,63 → 0,70 s | `DE CRISTIANO` entre comprimé et flou, puis devient net. `DE` blanc, `CRISTIANO` vert fluo. |
| 1,20 → 1,30 s | `DE CRISTIANO` se déforme et bave horizontalement pendant trois images, puis bascule sur `RONALDO` blanc. |
| 8,30 → 8,50 s | `LE` reste en place pendant l’apparition de `TERRAIN` vert sur la ligne du bas. À 8,50 s, le bloc est net. |
| 20,13 → 20,50 s | `PAS PRÊTS` reste lisible sur une ligne. Blanc pour `PAS`, menthe pour `PRÊTS`. |

Ajuste d’abord la silhouette des lettres et leur taille, puis le trait, le halo et la vitesse des transitions. Intègre le résultat dans le moteur que le projet utilise déjà. Si le projet est éditable, conserve les blocs, leur texte, leurs couleurs et leurs repères temporels éditables. Regroupe les réglages de style dans un seul preset ou composant réutilisable quand le moteur le permet.

## Ligature Œ (règle du 2026-12-04)
- Milker n'avait pas de glyphe « Œ » : le navigateur prenait une autre police, et « CŒUR » s'affichait
  avec un Œ d'un autre style. `fonts/Milker.otf` contient maintenant un « Œ/œ » construit à partir
  du O et du E de Milker : CŒUR, SŒUR, ŒIL, ŒUVRE s'affichent dans la même typo.
- `check_glyphs.py` est lancé par `burn.sh` avant chaque rendu : si « Œ » manque dans la police, il le
  remplace par « OE » ; si un autre caractère manque, l'export s'arrête.
- Ne pas changer le style des sous-titres pour régler un problème de caractère.

## Style « labo » — officiel depuis le 2026-12-08 (validé par Ivan)
Remplace la partie « Animation » ci-dessus (la typo, le trait, le halo noir et la position ne changent pas).
- **Entrée mot par mot** : dans une ligne, chaque mot arrive 45 ms après le précédent avec un rebond (ressort) et un flou
  horizontal court. La 2e ligne arrive à son repère audio en descendant légèrement. Sortie inchangée (étirement + flou).
- **Le bloc respire** : +3,5 % d'échelle pendant qu'il est affiché.
- **`"punch": true`** (sur un groupe ou une ligne) : le texte arrive en grand (×1,9) et se pose en 0,11 s avec un rebond
  et une petite secousse. Réservé aux 2–4 moments forts d'une vidéo (nom du joueur dont on parle, mot choc, chute).
- **`"scale": 1.2`** (groupe ou ligne) : grossit un mot clé (1,2 à 1,35), la largeur max (72 %) reste respectée.
- **Code couleur** (une couleur doit servir, plus de couleur au hasard) :
  | Couleur (`c`) | Sert pour | Exemple |
  |---|---|---|
  | `jaune` | joueurs, entraîneurs | GOUIRI, MOURINHO |
  | `cyan` | clubs, compétitions | MARSEILLE, LIGUE 1 |
  | `vert` | chiffres, scores | 6 MATCHS |
  | `magenta` | mot choc, chute | JAMAIS-VU |
  | `rouge` | négatif : blessure, défaite, carton | BLESSÉ, ROUGE |
  | `or` | trophées, records, Ballon d'Or | LIGA, BALLON D'OR |
  | `orange` | argent, transferts, salaires | 100 MILLIONS |
  | `violet` | chambrage, ironie | FOOTIX |
  | `menthe` | positif, éloge | ÉNORME |
  | `bleuciel` | l'adversaire (Barça, PSG…) | BARÇA |
  La majorité des mots reste en blanc.
