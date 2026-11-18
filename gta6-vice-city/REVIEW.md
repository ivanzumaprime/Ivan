# Revue du montage

## Choix créatifs
- **Réponse : la Sahara Arena.** Le détail mystère (les néons de la façade) et le plan large viennent de la même capture
  officielle (Vice_City_08). La correspondance est donc exacte. L'enseigne « sahara arena » est lisible dans l'image, et
  les trois indices y sont tous visibles : la grande roue, le panneau « Vice Beaches / Leonida Keys » et l'écran de basket.
- **Durée : 3 min 19.** Le défi fonctionne mieux court. Les grands plans du road trip (Keys, Vice City) occupent environ
  50 s, et allonger le film n'aurait ajouté que de l'attente avant les indices.
- **Trois mises en scène d'indice différentes** : 1. contours dessinés puis carte qui se resserre ; 2. fausse piste en
  carte postale, recadrage et lecture du panneau, Vice Beach barrée sur la carte ; 3. loupe, portrait-robot et la zone
  qui devient un point.
- **D'après la vidéo de référence** : panneaux d'arrivée en coin avec étiquette, équivalents réels sur la carte,
  photo épinglée sur la carte puis plongée dedans, retour sur la carte de l'État à la fin (détail dans `SOURCES.md`).

## Ce qui a été mesuré
- `hyperframes check` passe sans erreur.
- Fenêtres de recherche sans voix ni annotation : 3,8 s (indice 1), 3,7 s (indice 2), 3,7 s (indice 3) et 3,4 s de
  compte à rebours. C'est vérifié sur le rendu brouillon : le son y tombe à environ −30 dB, contre environ −17 dB quand la voix parle.
- Mix du brouillon : −14,5 LUFS intégrés, crête −1,1 dBFS. Un trou de 4,5 s avant la révélation (la montée fournie
  culmine à 3 s et non à 10 s) a été corrigé après mesure des enveloppes, puis revérifié sur l'export final.
- Raccord trajet → Vice City vérifié image par image (64,55 s / 64,65 s identiques).

## Ce qui n'a été que regardé, ou pas du tout
- Le son a été **mesuré, pas écouté**. La voix témoin est une synthèse : son intonation reste plate et quelques noms
  propres sont approximatifs. Elle est faite pour être remplacée (voir `NARRATION.md`).
- La vidéo de référence a été analysée sur un fichier en 256×144 (planches et transcription), pas en pleine définition.

## Point le plus faible
- L'indice 3 (l'écran de basket) est un recadrage très agrandi (environ ×4) d'une petite zone de la capture, donc un peu
  flou. Avec plus de temps : chercher une autre image officielle de l'arène (bande-annonce) pour un second angle net.

## Avertissements gardés volontairement
- `duplicate_audio_track` : la musique et les ambiances se chevauchent en fondu, c'est voulu.
- Contraste faible signalé à 1:39.6 sur des éléments de carte masqués à cet instant (faux positif).
- `data-hold` sur le plan large de la révélation et sur la « dernière chance » : l'immobilité laisse au
  spectateur le temps de vérifier.
