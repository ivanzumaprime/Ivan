# Sources et preuves

## Images de GTA 6 (toutes officielles)

Toutes les images du jeu viennent du pack officiel de **138 captures** publié par Rockstar Games sur
https://www.rockstargames.com/VI/media/screenshots (archive :
`https://media-rockstargames-com.akamaized.net/VI/downloads/screenshots/GTAVI_Screenshots.zip`).
Les noms de fichiers ci-dessous sont ceux de l'archive (résolution d'origine 3840 × 2160). Les coordonnées de
recadrage sont en pixels de cette résolution d'origine (x0, y0, x1, y1). Elles sont appliquées par `tools/prep_images.py`.

### La réponse : la Sahara Arena (Vice City, front de mer du centre-ville)

| Rôle dans la vidéo | Capture | Recadrage | Ce qu'on voit, et ce que ça prouve |
|---|---|---|---|
| **Détail mystère** (ouverture, dernière chance, début de la révélation) | `Places/Vice City/Vice_City_08.jpg` | (1840, 640, 2480, 1000), agrandi ×3 → `assets/img/mystery.jpg` | Panneaux gris aveugles traversés de lignes lumineuses orange et turquoise. Rien d'autre ne permet de situer le bâtiment. |
| **Indice 1 · la zone** | `Places/Vice City/Vice_City_11.jpg` | image entière → `assets/img/clue1-bay.jpg` | La baie au coucher du soleil, le front de mer du centre-ville et une **grande roue** au bord de l'eau (≈ x 2020, y 1300). Déduction : le lieu est au bord de la baie, côté centre-ville. La même grande roue se dresse derrière l'arène dans Vice_City_08 (≈ x 1644, y 436). On la voit aussi de jour dans `People/Jason and Lucia/Jason_and_Lucia_09.jpg`, en haut à droite. |
| **Fausse piste écartée** | `Places/Vice City/Vice_City_06.jpg` | image entière → `assets/img/lead-vicebeach.jpg` | Néons d'hôtel art déco (« Ocean View H… »), voiture « Vice Beach Police ». C'est la piste « néons = Vice Beach » que l'indice 2 écarte. |
| **Indice 2 · le panneau** | `Places/Vice City/Vice_City_08.jpg` | contexte (2380, 1100, 2900, 1392) → `clue2-context.jpg` ; panneau (2545, 1232, 2695, 1316) → `clue2-sign.jpg` | Deux panneaux verts d'autoroute. Celui de gauche indique **« EAST · Vice Beaches · Leonida Keys »**, celui de droite « South · US 1 · to I-395 · Tequesta ». Déduction : les plages sont une destination signalée vers l'est, donc on n'est pas sur Vice Beach. On est sur le continent, au bord d'une autoroute. |
| **Indice 3 · le détail** | `Places/Vice City/Vice_City_08.jpg` | écran (2540, 690, 2920, 940) → `clue3-board.jpg` ; ballon (2690, 800, 2810, 900) → `clue3-ball.jpg` | Écran géant au coin du bâtiment : **ballon de basket** et logo d'équipe. On lit « NARCOS ». La ligne en dessous est trop petite pour être lue avec certitude, donc la narration ne la cite pas. Déduction : une salle de sport, une arène. |
| **Plan large de la révélation** | `Places/Vice City/Vice_City_08.jpg` | image entière en 4K → `vc08-wide.jpg` ; enseigne (1400, 770, 1690, 900) → `reveal-name.jpg` | L'enseigne **« sahara arena »** en lettres blanches à gauche de la façade (≈ x 1460–1620, y 800–880), répétée sous l'écran (« …arena »). On voit aussi la façade aux néons, la grande roue derrière (indice 1), les panneaux d'autoroute à droite (indice 2) et l'écran de basket au coin (indice 3). |

**Pourquoi le plan final prouve la réponse.** Le détail mystère est découpé dans la capture même qui sert de plan
large. Dans la révélation, la carte postale du détail se pose exactement à sa place dans le plan large (même calcul
de cadrage, `compositions/reveal.html`), puis on élargit. Le spectateur voit les mêmes pixels se prolonger jusqu'à
l'enseigne « sahara arena ». Les trois indices sont ensuite entourés dans la même image. Cette correspondance
exacte est voulue et assumée : c'est la seule preuve qui ne dépend d'aucune interprétation.

**Limite à connaître.** Pour l'indice 1, on suppose que la grande roue de Vice_City_11 est celle qu'on voit derrière l'arène
dans Vice_City_08. C'est la seule grande roue de cette taille dans les captures officielles, toujours au bord de la
baie du centre-ville. Son éclairage diffère pourtant entre les deux images (blanc dans l'une, rayons colorés dans
l'autre). La narration dit seulement « là où tourne cette grande roue » et ne donne aucun nom.

### Road trip (décor, aucune valeur de preuve)

| Plan | Capture |
|---|---|
| Arrivée dans les Keys, puis poussée vers la ville au fond | `Places/Leonida Keys/Leonida_Keys_01.jpg` |
| Carte postale « The Rusty Anchor » | `Places/Leonida Keys/Leonida_Keys_03.jpg` (enseigne lisible sur la capture) |
| Carte postale « Priorité aux iguanes » | `Places/Leonida Keys/Leonida_Keys_02.jpg` |
| Carte postale « Pêche ? Quelle pêche ? » | `Places/Leonida Keys/Leonida_Keys_05.jpg` |
| Panneau « Vice City » sur les lettres géantes | `Places/Vice City/Vice_City_01.jpg` |
| Les tours au bord de l'eau | `Places/Vice City/Vice_City_10.jpg` |
| Vice City de nuit (titre et « des néons partout ») | `Places/Vice City/Vice_City_27.jpg` |

## Cartes

`assets/map/leonida.svg` et `assets/map/vicecity.svg` sont des **dessins originaux et illustratifs**, faits pour ce
projet. Ce ne sont ni des relevés ni des copies de la carte du jeu. Les positions sont approximatives, comme
l'indiquent les mentions à l'écran (« Carte illustrative · pas à l'échelle », « Itinéraire illustratif », « Schéma
illustratif »). Les noms de régions (Leonida Keys, Vice City, Grassrivers, Port Gellhorn, Ambrosia, Mount Kalaga)
reprennent les catégories de lieux du pack officiel.

## Son

| Élément | Fichier | Source | Licence |
|---|---|---|---|
| Musique, road trip et révélation | `assets/music/kim-lightyear-nights-in-june.mp3` | Kim Lightyear, « Nights In June » (Jamendo), https://archive.org/details/jamendo-228412 | CC BY 3.0 |
| Musique, indices | `assets/music/moonwalk-night-in-the-city.mp3` | Moonwalk, « Night In The City (Synthwave Pop) » (Jamendo), https://archive.org/details/jamendo-526012 | CC BY 3.0 |
| Vagues (Keys) | `assets/sfx/amb-waves.mp3` | Sukanta Majumdar, « Cox's Bazar – Ocean waves », https://archive.org/details/aporee_55131_63018 | Public Domain Mark 1.0 |
| Mouettes (Keys) | `assets/sfx/amb-gulls.mp3` | Paul La Luna, « Seagulls in Swanage », https://archive.org/details/SeagullsInSwanage | CC BY 4.0 |
| Ambiance de ville | `assets/sfx/amb-city-a.mp3`, `amb-city-b.mp3` | Flavien Gillié, « Liège – City ambience from a rooftop », https://archive.org/details/aporee_55892_63865 | Public Domain Mark 1.0 |
| Foule (révélation) | `assets/sfx/crowd-cheer.mp3` | David Jones, « A Cheering Crowd », https://archive.org/details/ACheeringCrowd | CC0 1.0 |
| Déclencheur photo (cartes postales) | `assets/sfx/shutter.mp3` | « Camera Shutter Sound », https://archive.org/details/CameraShutterSound | CC0 1.0 |
| Whoosh, pop, impacts, montée, clic | `assets/sfx/whoosh*.mp3`, `pop.mp3`, `impact-bass-*.mp3`, `riser.mp3`, `click-soft.mp3`, `sparkle.mp3` | Bibliothèque fournie par HyperFrames (Pixabay) | Licence Pixabay |
| Voix témoin | `assets/voice/*.wav` | Synthèse locale Kokoro-82M, voix « ff_siwis » (`npx hyperframes tts`) | Apache 2.0 (modèle) |

**Crédits à coller dans la description YouTube** (obligatoires pour les licences CC BY) :

```
Musique : « Nights In June » – Kim Lightyear (CC BY 3.0) · « Night In The City » – Moonwalk (CC BY 3.0), via Jamendo
Ambiance : « Seagulls in Swanage » – Paul La Luna (CC BY 4.0)
Images de GTA VI : captures officielles Rockstar Games
```

## Polices

Archivo Black et Inter (fournies par HyperFrames, OFL). Overpass (`assets/fonts/Overpass-Variable.ttf`, OFL),
pour les panneaux routiers. Permanent Marker (`assets/fonts/PermanentMarker-Regular.ttf`, Apache 2.0), pour
l'écriture manuscrite.

## Vidéo de référence

https://youtu.be/j4FrSyRDaYw (« Go on a Road Trip Through Leonida With Me Before GTA 6 Finally Comes Out! », 31 min 30 s).
Le titre et la durée sont accessibles, mais le téléchargement est bloqué par la vérification anti-robot de YouTube.
La vidéo n'a donc pas pu être visionnée. Le montage applique les principes décrits dans la demande : carte générale
qui se resserre sur un lieu, panneau routier à chaque arrivée, photos présentées comme des cartes postales. Il le
fait avec un habillage, des animations et une narration originaux. Aucune image de la vidéo de référence n'est
utilisée.
