# GTA 6 : peux-tu retrouver cet endroit de Vice City avec seulement 3 indices ?

Vidéo YouTube horizontale (1920 × 1080, 30 i/s, 3 min 19) pour la chaîne **Ivanzuma**, montée en JavaScript avec
[HyperFrames](https://hyperframes.heygen.com) (HTML + GSAP rendu image par image).

- **MP4 final** : `renders/gta6-vice-city-3-indices.mp4` (H.264, 1920×1080, 30 i/s, 3:19, −15 LUFS, 54 Mo). Le master
  de rendu à 148 Mo n'est pas versionné à cause de la limite de 100 Mo de GitHub ; `npx hyperframes render -q delivery` le recrée.
- **Narration minutée, prête à enregistrer** : [`NARRATION.md`](NARRATION.md)
- **Sources, preuves de chaque indice et licences** : [`SOURCES.md`](SOURCES.md)

## Le défi en une phrase

Le spectateur voit un détail (des lignes orange et turquoise sur des panneaux gris). Il a trois indices pour
trouver le lieu, en suivant un road trip des Leonida Keys jusqu'à Vice City. La réponse est la **Sahara Arena**.

## Déroulé

| Temps | Scène (`compositions/`) | Contenu |
|---|---|---|
| 0:00 | `cold.html` | Le détail mystère en plein écran, « Où est-ce ? », « 3 indices » |
| 0:09 | `title.html` | Titre et barème (indice 1 = légende, 2 = vrai local, 3 = touriste) |
| 0:18 | `map.html` | Carte originale de Leonida, départ des Keys, arrivée à Vice City |
| 0:33 | `keys.html` | Panneau « Leonida Keys » en coin avec étiquette, trois cartes postales, grand plan vers la ville |
| 0:55 | `drive.html` | La voiture suit l'itinéraire illustratif. La carte postale de Vice City s'épingle, puis la caméra plonge dedans jusqu'au plein écran |
| 1:04 | `vicecity.html` | Panneau « Vice City », grands plans de la ville |
| 1:16 | `clue1.html` | Indice 1 · la zone (baie et grande roue), puis la carte se resserre |
| 1:38 | `clue2.html` | Indice 2 · la fausse piste (Vice Beach), le panneau d'autoroute, Vice Beach barrée |
| 2:08 | `clue3.html` | Indice 3 · l'écran de basket, le portrait-robot, la zone devient un point |
| 2:28 | `lastcall.html` | Dernière chance : le détail et un compte à rebours 3-2-1 |
| 2:37 | `reveal.html` | Le détail devient une carte postale qui se cale dans le plan large, puis on élargit. Apparaissent la Sahara Arena et les trois indices entourés |
| 3:08 | `outro.html` | Retour sur la carte de Leonida et l'itinéraire complet, puis « Tu l'avais trouvé à quel indice ? » |

Chaque indice commence par l'image sans annotation, pendant 3,7 à 3,8 s, avec une barre « À toi de chercher ».
Ensuite viennent le guidage et une mise en scène différente à chaque fois : contours animés et étiquettes, puis
recadrage et lecture du panneau, puis loupe et portrait-robot.

## Modifier le projet

```bash
cd gta6-vice-city
npx hyperframes preview          # aperçu interactif (Studio) dans le navigateur
npx hyperframes check            # vérification complète
npx hyperframes render -q delivery -o renders/gta6-vice-city-3-indices.mp4   # export MP4
```

- **Textes à l'écran** : directement dans `compositions/<scène>.html`.
- **Habillage** (couleurs, panneaux routiers, cartes postales, minuteur) : `assets/css/common.css`.
- **Minutage global** (durée des scènes, départ de chaque réplique, musiques, bruitages, volume de la musique
  sous la voix) : `tools/build_index.py`, puis `python3 -I tools/build_index.py`, qui régénère `index.html`.
- **Images** : `tools/prep_images.py` recrée tous les recadrages à partir du pack officiel dézippé.
  Il prend deux arguments : le dossier de l'archive et `assets/img`.
- **Sons** : `tools/prep_audio.sh` découpe et normalise musiques et ambiances.

## Remplacer la voix témoin par ta voix

La voix actuelle est une **voix témoin de synthèse**, sur une piste séparée et remplaçable. Chaque réplique est un
fichier `assets/voice/<id>.wav` (ids et timecodes dans `NARRATION.md`).

1. Enregistre chaque réplique séparément et nomme-la `<id>.wav` (ou `.mp3`, en adaptant l'extension dans
   `tools/build_index.py`).
2. Remplace les fichiers dans `assets/voice/`.
3. Lance `python3 -I tools/build_index.py`. Les durées des clips et l'atténuation de la musique sous la voix sont
   recalculées automatiquement.
4. Si une prise dépasse nettement sa place, décale le départ de la réplique suivante dans le dictionnaire `VO`
   de `tools/build_index.py`.
5. Ré-exporte avec `npx hyperframes render -q delivery -o renders/gta6-vice-city-3-indices.mp4`.

Tu peux aussi enregistrer d'une traite en suivant le MP4. Dans ce cas, découpe ta prise aux timecodes de
`NARRATION.md`.

## Mixage

La voix est à +2 dB. La musique sort de la voix et la laisse passer : 36 % de son niveau quand quelqu'un parle,
55 % pendant les fenêtres de recherche (enveloppes générées par `tools/build_index.py`). Les ambiances (vagues,
mouettes, ville) n'accompagnent que les étapes du voyage. Pendant les recherches, un clic doux marque chaque
segment du minuteur.
