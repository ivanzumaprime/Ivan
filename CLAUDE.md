# Fiche montage — monteur IA d'Ivan

Relis cette fiche AVANT chaque montage. Chaque correction d'Ivan devient une règle ici
(section « Règles apprises »), avec la date.

## Compte actif

| Compte | Thème | Format |
|---|---|---|
| Ivanzuma | Foot, face caméra, avis/chambrage (fan du Real) | 9:16, 1080x1920, 30 fps |

Durées : courtes (10–30 s) ou longues (> 1 min). Environ 3 vidéos par semaine.
D'autres comptes viendront plus tard : un sous-dossier et une section de style par compte.

## Ce qu'Ivan m'envoie dans le chat

1. **Rush** : un MP4 avec toutes les prises. Parfois 2 MP4 : il le précise, et je les assemble
   dans l'ordre indiqué, en une seule vidéo.
2. **Script** : le texte de référence. Il sert à :
   - choisir les bonnes prises (voir « Nettoyage des prises ») ;
   - corriger l'orthographe des sous-titres, surtout les noms de joueurs et de clubs
     (la transcription se trompe : « la Miniamal » → Lamine Yamal, « Julcundé » → Jules Koundé).
3. **Images d'illustration** (B-roll) : fournies par Ivan, ou trouvées par moi sur internet
   **après validation d'Ivan** (voir « Règles apprises » du 2026-11-29). Je n'en génère jamais.
4. **Bruitages** : fournis par Ivan, rangés dans `assets/sfx/`.

## Pipeline

1. Transcription mot à mot avec horodatage (faster-whisper, en français).
2. Alignement transcription ↔ script → liste des passages gardés (timecodes).
3. **Plan de montage proposé dans le chat d'abord** (moments à illustrer, images, coupes), puis montage
   après validation d'Ivan (rétabli le 2026-12-03).
4. Rendu HyperFrames → vidéo envoyée dans le chat.
5. Ivan valide → copie dans `exports/ivanzuma/`. Pas de validation = rien n'est rangé ni publié.

## Nettoyage des prises (règle clé)

- Une phrase **commencée puis reprise** est un bégaiement ou une prise ratée. On garde
  **la dernière version complète**, et on supprime les débuts avortés.
  Exemple : « Ronaldo va jouer… » puis « Ronaldo va jouer avec l'OM » → on garde uniquement la seconde.
- Si deux prises sont complètes, on garde la plus fluide (sans hésitation), sinon la dernière.
- On coupe les silences, les « euh », les respirations longues → jump cuts serrés.
- On ne garde que ce qui correspond au script. Un passage hors script est signalé à Ivan, pas inventé.
- En cas de doute sur une coupe, je le signale dans le chat au lieu de deviner.

## Style actuel (vidéo de référence, à améliorer ensemble)

- **Sous-titres** : du début à la fin, **un mot à la fois**, en MAJUSCULES, police très grasse
  avec contour noir épais. Position : **sous le menton, au niveau du col du maillot**
  (centre vers y ≈ 1235 px sur 1920, voir « Règles apprises » du 2026-12-01).
  Couleurs qui alternent : cyan, jaune, vert, blanc.
- **Titre d'accroche** : au début, choisi par moi. Les sous-titres restent affichés en même temps.
- **Zooms** : cadrage stable avec dérive lente par défaut ; un zoom d'accent fluide seulement sur
  une phrase forte (voir « Règles apprises » du 2026-11-23, qui priment).
- **Images d'illustration** : environ la moitié de la vidéo. Elles arrivent sur le mot qui en parle
  (joueur, club, score), légère animation, et les sous-titres restent par-dessus.
- **Transitions** : flou de mouvement ou coupe sèche.
- **Bruitages** : whoosh sur les zooms bruts et les transitions, impacts sur les mots forts.
  Insert d'image plein écran qui illustre un propos simple : un son de `assets/sfx/insert/`
  (voir « Règles apprises » du 2026-11-27).
- **Musique** : aucune. Ivan l'ajoute dans l'app au moment de poster.
- **Ennemi n°1** : le manque de dynamisme. Il faut que quelque chose change à l'écran
  toutes les 1 à 2 secondes (coupe, zoom, image, couleur).

## Pistes d'amélioration (à décider avec Ivan)

- Couleur qui sert à quelque chose (mots-clés, noms de joueurs, scores) au lieu d'être aléatoire.
- Police plus marquée et pop-in animé des mots.
- Hook plus fort sur les 2 premières secondes.

## Sécurité — ce que je peux toucher

✅ Autorisé :
- lire les rushes, scripts, images et bruitages envoyés par Ivan ;
- créer les montages dans `projects/` et les rendus de travail ;
- après le « OK » d'Ivan, copier la vidéo finale dans `exports/`.

❌ Interdit :
- supprimer ou modifier un rush original ;
- publier quoi que ce soit sans un « OK » explicite d'Ivan pour CETTE vidéo ;
- afficher, copier ou committer un token, une clé ou un mot de passe ;
- toucher à des fichiers en dehors des dossiers du projet ;
- générer des images, des voix ou des visages (rien d'inventé : seulement les vrais rushes d'Ivan).

## Publication (plus tard)

Objectif : un connecteur MCP (Metricool ou équivalent) pour TikTok, Instagram, Facebook et YouTube.
Le compte Instagram est relié à une Page Facebook. Toujours avec la validation d'Ivan avant chaque post.

## Règles apprises

### 2026-11-23 — retours sur « Malédiction du Ballon d'Or » (V1 → V2)

- **Zooms brusques = exception.** Uniquement sur une phrase vraiment forte (révélation, phrase choc),
  et en interpolation fluide (ease-in/out), pas en coupe sèche. Pas de zoom à chaque nouvelle phrase.
  Par défaut : cadrage stable, légère dérive lente. Le dynamisme vient des coupes, des images et du calage sur la voix.
- **Images d'illustration : effet « bonbon pétillant ».** Apparition propre (fondu court ou coupe sèche),
  puis mouvement discret : flottement de quelques px, oscillation douce, petit rebond souple, parallax ou Ken Burns lent.
  Échelle ~1 à 3 %, vitesses progressives, un mouvement différent pour chaque image.
- **Jamais de zoom agressif sur les images** : pas de gros grossissement à l'apparition, pas de visages
  agrandis, ne pas couper les éléments importants. L'image doit rester lisible en entier.
- **Sous-titres validés tels quels** (typo, couleurs, taille, position, un mot à la fois) : ne plus y toucher.
- Règle générale : chaque animation doit servir (compréhension, rythme ou impact), sinon on ne la met pas.

### 2026-11-27
- **Bruitages d'insert** : `assets/sfx/insert/insert_01.m4a`, `insert_02.m4a`, `insert_03.m4a`
  (sons courts, ~0,3 s, recoupés pour démarrer sans silence). À chaque **insert d'image complète**
  (plein écran) qui illustre un **propos basique**, je cale un de ces 3 sons pile sur l'apparition
  de l'image. Je choisis librement parmi les 3 à chaque fois, en variant pour ne pas répéter
  le même deux fois d'affilée.

### 2026-11-29 — motion design (vidéo « OM 2-0 Levski Sofia », validée comme référence)
- **Toujours du motion design avancé**, au niveau de ce montage, sur chaque vidéo :
  compositions à plusieurs calques, logos en 3D (profondeur, lumière, reflets),
  parallaxe et caméra virtuelle, détourages, transitions créatives facecam ↔ illustration,
  inserts plein écran avec les sous-titres gardés par-dessus. Tout calé sur les mots importants.
  Une animation différente pour chaque composition, et la facecam reste l'élément principal.
- **Habillages façon retransmission (bandeau de score, bandeaux en bas de l'écran, tags) et stats
  animées : seulement si Ivan m'a fourni des références** (bandeau de score, logos des clubs…).
  Sans référence fournie, je n'en fais pas.
- **Avant de lancer le montage** : je propose à Ivan une liste des moments à illustrer et des
  sources d'images supplémentaires (ce qu'il peut m'envoyer, ou ce que je peux chercher sur
  internet). On valide ensemble les images retenues, puis seulement je lance le montage.
  Une image trouvée sur internet n'est jamais utilisée sans son accord.

### 2026-12-01 — retours sur « La règle qui tue le foot » (V1 → V2)
- **Sous-titres un peu plus bas** : centre vers y ≈ 1235 px (haut du bloc à 1180 px sur 1920),
  au niveau du col du maillot, au lieu de juste sous le menton (≈ 1090 px). Les graphismes du bas
  (cartes, panneaux, bulles) se placent en dessous pour ne pas chevaucher les sous-titres.
- **Pas de virgule collée au mot dans les sous-titres** (« FOOT, » → « FOOT »).

### 2026-12-01 — retours sur « Álvarez infiltré » (V1 → V2)
- **Les petites compositions (logos + chiffres, médaillon joueur + nom) vont au-dessus de la tête
  d'Ivan**, dans la zone libre du haut (y ≈ 40–460 px), pas sur le maillot.
- Sur cette vidéo, Ivan a retiré le titre d'accroche pour laisser cette zone aux compositions.
  Si une composition arrive dans les 2 premières secondes, je n'y mets pas de titre.
- **Aucun fondu depuis le noir au début de la vidéo** : la première image est directement la facecam
  (le hook doit accrocher dès la première frame).

### 2026-12-02 — retours sur « Jorge Jesus » (V1 → V2)
- **Sous-titres : toujours le nouveau style** de `video/subtitles/ivanzuma/` (branche
  `claude/video-effects-professional-q9whyv`) : police Milker, groupes de 1–2 mots (3 max), une ou
  deux lignes, majorité en blanc avec une couleur d'accent sur les mots porteurs, halo noir,
  entrées/sorties avec flou horizontal, preset `preset.js` (centre y ≈ 61 %). Il remplace l'ancien
  style « un mot à la fois, couleurs qui alternent ». Lire `CONSIGNE.md` avant chaque montage.
- **Halo NOIR sur TOUS les mots**, blancs comme en couleur, jamais de halo blanc ni coloré
  (`haloColor: '#000000'` dans `preset.js`).
- **Pas de médaillon / tête découpée au-dessus de la tête d'Ivan sur cette vidéo** (rond Jorge Jesus
  du début, rond « ABSURDE », tête avec le caca de la fin) : Ivan les a retirés. Ne pas en abuser.


### 2026-12-02 — « Bayern = Fortnite »
- ~~Plus de plan de montage~~ : **annulé le 2026-12-03**, voir plus bas.
- **Ne pas vérifier les infos du script** : le script d'Ivan fait foi, pas de recherche pour
  vérifier les faits. Je ne m'en sers que pour l'orthographe et le choix des prises.

### 2026-12-02 — étalonnage couleur : annulé le 2026-12-03
- **Pas d'étalonnage couleur** (`video/effects.sh`) : Ivan l'a retiré. La vidéo garde la lumière d'origine.

### 2026-12-03 — retour du plan de montage
- **Toujours proposer le plan de montage AVANT de monter** : moments à illustrer, images utilisées
  ou à trouver, coupes. J'attends la validation d'Ivan, puis seulement je lance le montage.
  La règle du 2026-11-29 (« Avant de lancer le montage ») s'applique de nouveau.
- La règle « ne pas vérifier les infos du script » (2026-12-02) reste valable.

### 2026-12-04 — ligature « Œ » dans les sous-titres (règle permanente)
- La police Milker n'avait pas de « Œ » : « CŒUR » s'affichait avec un Œ d'une autre police.
  Correction faite dans le kit (branche `claude/video-effects-professional-q9whyv`) : `fonts/Milker.otf`
  contient maintenant un « Œ/œ » dessiné à partir du O et du E de Milker → CŒUR, SŒUR, ŒIL, ŒUVRE
  s'affichent dans la même typo.
- Si un jour la police utilisée n'a pas le glyphe, **remplacer systématiquement « Œ » par « OE »**
  (COEUR, SOEUR, OEIL, OEUVRE). `check_glyphs.py` le fait automatiquement dans `burn.sh`.
- **Avant chaque export** : vérifier le rendu des caractères spéciaux (Œ, accents, apostrophes,
  guillemets) : `check_glyphs.py` + une capture de chaque mot concerné.
- Ne jamais modifier le style général des sous-titres pour régler un problème de caractère.

### 2026-12-04 — retours sur « Endrick AC Milan » (V2 → V3) : doser les zooms
- **Cadrage fixe sur chaque prise** : je recentre la tête d'Ivan une fois par prise (position médiane),
  sans suivi image par image ni dérive/respiration de caméra. Le suivi continu donnait des
  « zooms » involontaires quand Ivan bouge ou s'avance (ex. « laisser partir »).
- **Zooms d'accent : rares et seulement sur une vraie phrase forte.** Validé : « on va le regretter
  toute notre vie ». Pas de zoom sur les phrases normales, ni de zoom lent sur les images
  quand Ivan ne l'a pas demandé.
