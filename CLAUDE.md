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

## Motion design → skill `ivanzuma-motion-design`

Dès qu'un montage contient du motion design (inserts, compositions, joueurs détourés, logos, transitions,
caméra virtuelle, texte cinétique, particules, synchro voix/sons), **charger d'abord**
`.claude/skills/ivanzuma-motion-design/SKILL.md` (les 12 lois + la carte des références), puis lire seulement
les références utiles au plan en cours. Il fournit `lib/motion.js` (courbes, ressorts, transitions, caméra),
`lib/effects.js` (effets prêts : insert, carte joueur, duel de logos 3D, carte qui se retourne, tampon, stat,
panneaux, flèche, projecteur, titre cinétique), le gabarit `templates/comp-base.html` et les scripts
`render.js` (rendu parallèle), `assemble.py` (voix −14 LUFS + bruitages), `qa.py` (contrôle mesuré),
`sheet.py` (planches), `ref-analyze.py` (vidéo de référence). Les règles de cette fiche priment sur le skill.
Test du skill : `bash .claude/skills/ivanzuma-motion-design/scripts/selftest.sh`.

## Pipeline

1. Transcription mot à mot avec horodatage (faster-whisper, en français). Si le modèle Whisper n'est pas
   téléchargeable (Hugging Face bloqué), `tools/transcribe_parakeet.py` (modèle Parakeet TDT v3 de sherpa-onnx,
   téléchargé depuis les releases GitHub k2-fsa/sherpa-onnx). Puis `tools/silences.py` pour les coupes.
2. Alignement transcription ↔ script → liste des passages gardés (timecodes).
3. Montage lancé directement (pas de plan à valider, règle 2026-12-02), sans titre d'accroche.
4. Rendu (moteur `seek(t)` + Playwright, outils du skill `ivanzuma-motion-design`) → contrôle `qa.py` +
   planches → vidéo envoyée dans le chat, **sans étalonnage** (règle du 2026-12-06 : plus jamais l'« éclairage » GRADE).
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
- **Titre d'accroche** : **jamais** (règle 2026-12-02). Aucun titre sur les vidéos.
- **Zooms** : cadrage stable avec dérive lente par défaut ; un zoom d'accent fluide seulement sur
  une phrase forte (voir « Règles apprises » du 2026-11-23, qui priment).
- **Images d'illustration** : environ la moitié de la vidéo. Elles arrivent sur le mot qui en parle
  (joueur, club, score), légère animation, et les sous-titres restent par-dessus.
- **Transitions** : flou de mouvement ou coupe sèche.
- **Bruitages** : whoosh sur les zooms bruts et les transitions, impacts sur les mots forts.
  Insert d'image plein écran qui illustre un propos simple : un son de `assets/sfx/insert/`
  (voir « Règles apprises » du 2026-11-27).
- **Musique** : aucune par défaut (voir « Règles apprises » du 2026-12-07 et 2026-12-08). Une musique n'est ajoutée que sur demande d'Ivan.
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
- **Sous-titres : toujours le nouveau style** de `video/subtitles/ivanzuma/` : police Milker, groupes de 1–2 mots (3 max), une ou
  deux lignes, majorité en blanc avec une couleur d'accent sur les mots porteurs, halo noir,
  entrées/sorties avec flou horizontal, preset `preset.js` (centre y ≈ 61 %). Il remplace l'ancien
  style « un mot à la fois, couleurs qui alternent ». Lire `CONSIGNE.md` avant chaque montage.
- **Halo NOIR sur TOUS les mots**, blancs comme en couleur, jamais de halo blanc ni coloré
  (`haloColor: '#000000'` dans `preset.js`).
- **Pas de médaillon / tête découpée au-dessus de la tête d'Ivan sur cette vidéo** (rond Jorge Jesus
  du début, rond « ABSURDE », tête avec le caca de la fin) : Ivan les a retirés. Ne pas en abuser.


### 2026-12-02 — retours sur « Messi / Neymar-Mbappé » (V1 → V2)
- **Sous-titres toujours au même endroit** (position du preset), jamais déplacés plus haut ou plus bas.
  Si une image a du texte à cet endroit, c'est l'image qu'on réduit/déplace, pas les sous-titres.
- Ivan a retiré la flèche dessinée sur la photo et un insert plein écran redondant (Messi détouré
  sur « lutin ») : pas d'annotation gratuite, pas d'insert qui répète un nom déjà illustré.
- Sur cette vidéo seulement : bruitages d'insert sur la moitié des inserts (pas une règle générale).

### 2026-12-02 — cadrage facecam
- **Tête d'Ivan toujours recadrée au centre** (axe horizontal x = 540) sur toutes les vidéos, à chaque plan
  facecam, zooms compris. Mesurer la position réelle du visage dans le rush (2–3 images), puis
  `M.faceDrift(t, {face: [x_mesuré, y_mesuré], target: [540, y]})`.

### 2026-12-02 — retours sur « Real – Real Sociedad / on va fermer vos bouches » (V1 → V2)
- **Jamais de titre sur les vidéos** (ni titre d'accroche au début, ni gros titre de texte en haut de l'écran).
  Les sous-titres suffisent. Remplace l'ancienne consigne « titre d'accroche choisi par moi ».
- **Silences coupés au ras de la voix** : quand Ivan finit une phrase, on coupe juste après le dernier son
  (≈ 0,08 s de marge), on ne laisse pas de blanc. Les mots de fin de la transcription (Whisper/Parakeet)
  débordent souvent de 0,3 à 0,7 s dans le silence : ne pas s'y fier, couper sur l'**énergie de la voix**
  (seuil ≈ −40 dB pour la fin, ≈ −52 dB pour reculer le début et ne pas couper l'attaque du mot ;
  pause interne > 0,20 s supprimée). Outil : `tools/silences.py`. Après coupe, re-transcrire pour
  vérifier qu'aucun mot n'a sauté.
- **Pas de doublon d'image** : une image/composition déjà montrée n'est pas réutilisée une 2e fois
  dans la même vidéo (Ivan a retiré le retour de la carte du score 1-2 sur « des défaites du Real »).
- **Bruitages d'insert beaucoup moins forts** : `gain` ≈ 0.15 dans `sfx.json` (Ivan a trouvé 0.8 puis 0.4
  encore trop fort), à chaque fois.

### 2026-12-02 — « Bayern = Fortnite » (règles reprises de la branche `claude/wizardly-hawking-f7mvhv`)
- **Plus de plan de montage** : je monte directement dès réception du rush, du script et des images,
  sans proposer de liste de coupes ni de moments à illustrer (remplace la règle « Avant de lancer
  le montage » du 2026-11-29). Je travaille avec les images fournies.
- **Ne pas vérifier les infos du script** : le script d'Ivan fait foi, pas de recherche pour
  vérifier les faits. Je ne m'en sers que pour l'orthographe et le choix des prises.

### 2026-12-02 — étalonnage couleur (« l'éclairage ») — ANNULÉ le 2026-12-06
- Ancienne règle (chaîne `GRADE` de `video/effects.sh` appliquée à la fin) : **supprimée**, voir la règle du 2026-12-06.

### 2026-12-02 — motion design plus riche (demande d'Ivan sur « Real – Real Sociedad » V3)
- Utiliser vraiment le skill et ses effets : logos 3D (`FX.logoDuel`, `M.logo3d`) avec les écussons **détourés
  depuis les images d'Ivan** (flood-fill du fond + agrandissement), pictos dessinés en SVG qui illustrent la
  phrase (bulles de commentaires, icône muet, sablier…), glitch RVB sur le mot choc (plus systématique, voir 2026-12-06), rayons et
  paillettes sur une victoire/trophées, fuites de lumière sur quelques coupes, iris depuis un logo vers l'insert.
  Une composition toutes les 1–2 s, un mouvement différent pour chacune.

### 2026-12-02 — retours sur « Real – Real Sociedad » (V3 → V4)
- **Pas de tampon texte** (ex. « FOOTIX » au-dessus de la tête) : le mot est déjà dans les sous-titres.
- **Pas de logo seul au-dessus de la tête** juste avant un insert du même club (logo Real Sociedad retiré).
- **Pas de rayons de lumière jaunes en traits** (god rays) : sur les trophées, les paillettes suffisent.

### 2026-12-04 — retours sur « Yamal blessé » (V1 → V2) — coupes de silence
- **Coupes moins brutales** (corrige la règle « silences coupés au ras de la voix » du 2026-12-02) :
  garder ~0,12 s avant le premier mot et ~0,15 s après le dernier mot de chaque prise, fondu audio
  40–60 ms. Ne plus supprimer les petites respirations à l'intérieur d'une phrase (pauses < 0,35 s) :
  on ne coupe que les vrais silences entre prises, les prises ratées et les « euh ».

### 2026-12-06 — retours sur « Duo João Félix – CR7 » (V1 → V2)
- Ivan a retiré les **pictos dessinés au-dessus de sa tête** : la jauge de niveau (avec sa coche verte)
  sur « niveau actuel / aucun doute » et le cercle de 12 étoiles sur « grand club européen ».
  Ne plus illustrer une idée abstraite par un picto SVG décoratif au-dessus de la tête ;
  sans image d'Ivan pour ce passage, la facecam seule suffit.
- **Jamais de fuites de lumière** (voile orange/rose sur les coupes) : Ivan n'aime pas cet effet,
  à ne plus mettre sur aucune vidéo (remplace la mention « fuites de lumière » de la règle du 2026-12-02).

### 2026-12-06 — retours sur « Plat préféré ou foot » (V1 → V2)
- **Pas de balance dessinée au-dessus de la tête** (pictogramme « choix » sur « choisir ») : Ivan l'a retirée,
  avec l'assiette et le ballon qui tombaient dans ses plateaux (même règle que les pictos ci-dessus).
  Son image de plat passe à la place en insert plein écran sur « plat préféré ».

### 2026-12-06 — retours sur « Plat préféré ou foot » (V3 → V4)
- **Plus jamais d'« éclairage »** (étalonnage `GRADE` de `video/effects.sh` : contraste, saturation, courbe,
  balance, accentuage, vignettage, grain) : Ivan l'a fait retirer sur la V3 et ne le veut plus sur **aucune vidéo**.
  La vidéo livrée est la sortie directe d'`assemble.py` (compositions + sous-titres + son), sans traitement couleur.

### 2026-12-07 — image en plusieurs parties (vidéo Barça)
- Quand une image a plusieurs parties (haut/bas, avant/après), on garde toujours l'image entière.
- Quand Ivan dit « en haut » ou « en bas », la partie citée est mise en avant : l'autre partie s'assombrit
  et un cadre clair entoure la bonne.
- On ne recadre jamais une partie seule sur un fond flouté. Revenir à la même image pour la 2e partie est voulu : ce n'est pas un doublon.

### 2026-12-07 et 2026-12-08 — recadrage facecam au centre
- La tête d'Ivan est suivie image par image (plus une position unique par prise). Pas de balancement gauche-droite ;
  le zoom monte juste assez pour garder la tête centrée.
- On centre la **tête**, pas les yeux : quand Ivan tourne la tête de profil, le suivi compense pour ne pas le décentrer.
- Contrôle : remesurer sur la vidéo finale (écart moyen visé : moins de 10 px) et vérifier à l'œil les passages où il tourne la tête.

### 2026-12-07 et 2026-12-08 — musique de fond (sur demande uniquement)
- Par défaut : **pas de musique**. J'en mets une seulement quand Ivan le demande.
- Réglage : volume bas, environ 15 dB sous la voix. La musique démarre à la première image et s'efface sur la dernière seconde.
  Le volume est mesuré pour chaque morceau.
- Retirer le silence et le bruit de tap au début des enregistrements d'écran.
- Musiques dans `assets/music/` : quand Ivan cite un de ces noms, je prends le fichier correspondant :
  « lacrimosa » → `lacrimosa.m4a` (requiem de Mozart, dramatique) ;
  « sujet ton énerver » → `sujet_ton_enerver.m4a` (piano et boîte à musique, inquiétante) ;
  « Epic musique » → `epic_musique.m4a` (piano et violon).

### 2026-12-08 — sous-titres : style labo devenu officiel
- Le style labo de `video/subtitles/ivanzuma/` (fichiers `overlay.html`, `preset.js`, `CONSIGNE.md`, `README.md`) est la référence.
- Animation : mots qui entrent un par un (45 ms d'intervalle) avec rebond ; le bloc grossit de 3,5 % pendant l'affichage.
- Option « punch » : texte en grand (×1,9), posé avec rebond et petite secousse. À garder pour 2 à 4 moments forts par vidéo.
- Option « scale » : mot clé agrandi de 1,2 à 1,35.
- Ne change pas : police Milker, contour noir, halo noir, position, sortie.
- Code couleur (majorité en blanc) : jaune = joueurs, entraîneurs ; cyan = clubs, compétitions ; vert = chiffres, scores ;
  magenta = mot choc, chute ; rouge = négatif (blessure, défaite, carton) ; or = trophées, records ;
  orange = argent, transferts, salaires ; violet = chambrage, ironie ; menthe = positif, éloge ; bleu ciel = l'adversaire (Barça, PSG…).

### 2026-12-08 — outils de rendu
- Les rendus des compositions et des sous-titres utilisent Google Chrome (installé sur le Mac d'Ivan) avec Playwright (`package.json`).

### 2026-12-06 — retours sur « Amine Gouiri » (V1 → V2)
- **Plus de glitch RVB systématique sur la tête d'Ivan** (le dédoublement rouge/cyan sur le mot choc) : Ivan le trouve
  très répétitif, il était sur toutes les vidéos. Par défaut : rien. Si un mot fort mérite un effet sur la facecam,
  en choisir un autre, **différent d'une vidéo à l'autre et cohérent avec ce qu'il dit** (ex. « c'est du jamais-vu »
  → poussée lente vers son visage). Le glitch reste possible seulement si la phrase parle vraiment de bug/panne/choc.

### 2026-12-08 — détails techniques (complément des règles du 2026-12-07 / 2026-12-08 ci-dessus)
- **Suivi de la tête** : détecteur YuNet d'OpenCV (`~/.cache/ivan-models/yunet.onnx`), mesuré à **chaque image** du rush coupé.
  Centre de la tête (et pas des yeux) : `x_tête = milieu_yeux − 5 × (|nez − milieu_yeux − 12| − 10)` (signé, zone morte ±10 px),
  y = nez. Script de référence : `projects/2026-12-07-om-prime/faces_head.py`. Lissage gaussien dans chaque prise
  (σ ≈ 0,16 s, 0,05 s près d'une coupe, jamais à travers une coupe ; coupes calées sur l'image exacte), rejet des fausses
  détections (y hors 780–1060, écart > 60 px à la médiane). Caméra : aucune dérive horizontale, zoom minimum
  `max(540/x, 540/(1080−x))`, nez placé vers y = 870. Exemple complet : `comp.html` + `facetrack.js` des projets du 2026-12-07.
- **Musique de fond** : ajoutée comme entrée de `sfx.json` (`t: 0`, fichier `music_bed.m4a` coupé à la durée de la vidéo avec
  fondu de sortie 1 s). `gain = 10^((−29 − LUFS_morceau)/20)` pour viser ≈ −29 LUFS sous une voix à −14 LUFS
  (mesure : `ffmpeg -i f.m4a -af ebur128 -f null -`).
- **Musiques du dépôt** (`assets/music/`, silence de début déjà retiré) : `lacrimosa.m4a` (54 s, −16,5 LUFS),
  `sujet_ton_enerver.m4a` (37 s, −12,4 LUFS), `epic_musique.m4a` (39,6 s, −8,4 LUFS),
  `musique_psg_villa.m4a` (75,5 s, −10,3 LUFS, envoyée en 2 parties MP3 recollées ; utilisée sur « PSG – Aston Villa », gain 0.116 ; nom validé par Ivan).
  `musique_barca_city.m4a` (17,9 s, −15,0 LUFS, enregistrement d'écran, tap du début retiré ; utilisée sur « Barça – City », gain 0.2 ; nom validé par Ivan).
  `musique_mbappe_cr7.m4a` (27,8 s, -11,3 LUFS, enregistrement d'écran, début retiré ; utilisée sur « Mbappé – Cristiano » ; nom validé par Ivan).
  `musique_club_disparu.m4a` (48,2 s, -13,6 LUFS, enregistrement d'écran, blancs de début/fin retirés ; utilisée sur « Imagine que ton club n'existe plus » ; nom validé par Ivan).
  `musique_mbappe_28_ans.m4a` (76,9 s, enregistrement d'écran ; le morceau monte d'environ 17 dB au fil du temps, donc **volume nivelé** (gain lissé sur 3 s) pour rester constant sous la voix ; utilisée sur « Mbappé 28 ans », gain 0.785 après nivellement).
- **Image avec du texte sous les sous-titres** (ex. score « 1-0 ») : réduire l'image (≈ 80 %) sur un fond flouté d'elle-même
  pour que le texte passe au-dessus des sous-titres (règle du 2026-12-02 : on déplace l'image, jamais les sous-titres).
- **Classement animé** (« L'OM passe devant le PSG ») : exemple dans `projects/2026-12-07-om-prime/comp.html` — les deux lignes
  du tableau sont découpées en bandes qui s'échangent, les numéros de rang restent fixes, aucun chiffre inventé.
- **Sous-titres** : moteur du style labo dans `video/subtitles/ivanzuma/overlay.html` + `preset.js` (référence d'origine :
  `projects/labo-sous-titres/`, avec `palette.png` = planche du code couleur et `nouveau.json` = exemple Gouiri).
- **Rendu** : `scripts/render.js` (compositions) et `video/subtitles/ivanzuma/render.js` utilisent Google Chrome s'il est
  installé sur le Mac (`/Applications/Google Chrome.app`), sinon le Chromium de Playwright.
- **Transcription de secours** : Parakeet (`tools/transcribe_parakeet.py`, modèle `~/.cache/hyperframes/parakeet/parakeet-tdt-0.6b-v3-int8`)
  quand Hugging Face ne répond pas. Le relancer sur un passage douteux : il peut rater une prise entière (cas du 2026-12-07).

### 2026-12-08 — retours sur « Le PSG va perdre contre Aston Villa » (V1 → V4)
- **Plus jamais de fond flouté** derrière ou autour d'une image (Ivan l'a fait retirer en V2). Quand on déplace ou coupe une
  image, on remplit les vides avec des morceaux **nets** de la même image (zones de fond vides) ou un reflet net du bas.
- Sur l'affiche du **score 3-2**, Ivan ne voulait **rien de superposé** : ni l'affiche coupée en deux, ni le score copié qui
  rebondit. → affiche entière, réduite en haut (top 20 px, centrée, coins arrondis) pour que les sous-titres passent sur sa zone
  vide du bas, fond uni de sa couleur de bord. Les autres compositions de la vidéo (affiche coupée avec logos qui tombent,
  chiffre qui rebondit avec paillettes, reflet sur un bandeau) ne lui posaient pas de problème : ce n'est pas une règle générale,
  mais en cas de doute sur une affiche de score, la montrer entière sans rien dessus.
- **Pas de reflet miroir** pour combler le vide quand on déplace une image (Ivan, « Barça – City » V1 : « ça ne rend pas bien »).
  Pour libérer la zone des sous-titres : agrandir légèrement l'image (×1,1 environ) calée en haut ou en bas, ou la réduire
  entière sur fond uni ; jamais de morceau retourné ni de flou.

### 2026-12-08 — retours sur « Mbappé – Cristiano » (V1 → V2) — coupes
- Ivan a trouvé dans la V1 un **bout de phrase en double** (« et qu'il… et qu'il finira ») et un **passage vide** gardé.
  Cause : les horodatages de Parakeet étaient décalés d'environ 0,5 s sur ce rush, donc les coupes calculées depuis les mots
  ont repris la fin d'une prise ratée et gardé un petit bruit (« Mm-hmm », −32 dB) comme segment.
- Désormais : **choisir les coupes sur les régions de voix mesurées à l'énergie** (seuil −40 dB, pauses < 0,30 s fusionnées),
  chaque région transcrite seule, puis garder la dernière région complète de chaque phrase (marge 0,12 s avant / 0,15 s après,
  sans jamais déborder sur la région précédente). Supprimer tout segment sans parole (< −30 dB ou transcription vide).
- Outils : `tools/regions_voix.py` (régions de voix transcrites), `tools/coupe_segments.sh` (coupe + images du cut),
  `tools/verif_segments.py` (contrôle des segments), `tools/tete_mesure.py` + `tools/tete_lissage.py` (suivi de la tête).
- **Contrôle obligatoire avant envoi** : re-transcrire l'audio de la vidéo finale région par région et vérifier qu'aucune phrase
  n'apparaît deux fois et qu'il n'y a pas de blanc (> 0,45 s) ni de bruit seul.
- Ivan a aussi retiré les **paillettes dorées autour de sa tête** (« 1200 ou 1300 buts ») : pas de paillettes ni d'étoiles
  sur la facecam ; les paillettes restent possibles seulement sur une image/affiche (trophée, chiffre).

### 2026-12-21 — retours sur « Mbappé 28 ans / masterclass » (V1 → V2) — silence avant une phrase
- Ivan a trouvé un **silence trop long avant « qu'il va conserver son Pichichi »** (≈ 0,6 s). Cause : un petit clic (−40 dB pendant
  20 ms) 0,3 s avant la voix avait fait démarrer la région de voix trop tôt.
- Désormais : le début d'une prise se cale sur la **première voix tenue** (au moins 60 ms au-dessus de −40 dB), puis 0,12 s de marge.
  `tools/regions_voix.py` applique cette règle.
- **Contrôle avant envoi** : pour chaque segment, la voix doit démarrer vers +0,12 s et finir vers −0,15 s. Tout segment qui a plus de
  0,25 s de silence au début ou à la fin est recoupé.

### 2026-12-21 — retours sur « Mbappé 28 ans / masterclass » (V2 → V3) — image qui déborde
- Ivan a retiré l'affiche Mbappé–Ronaldo (violette) sur « ça se trouve aujourd'hui… cinquième ou sixième Ballon d'or » :
  il voulait sa facecam sur cette phrase. L'affiche reste seulement sur « plusieurs Ligues des champions à son palmarès ».
- Désormais : **une image ne déborde pas sur la prise suivante**. Elle s'arrête à la coupe de la phrase qu'elle illustre,
  et la phrase suivante reste en facecam, sauf si Ivan demande le contraire.

### 2026-12-22 — musique qui monte en volume (« Mbappé 28 ans » V4)
- Quand une musique devient plus forte au fil du morceau, je **nivelle son volume** avant de la mettre sous la voix (gain lissé
  sur environ 3 s, puis limiteur), pour qu'elle reste à environ −29 LUFS du début à la fin et ne passe jamais au-dessus de la voix.
  Contrôle : le niveau court terme de la musique ne doit pas dépasser −25 LUFS (la voix est à −14).

### 2026-12-25 — retours sur « Noël : une parodie personnalisée » (V1 → V2)
- Ivan a remplacé le **disque de musique** (vinyle dessiné) par **son perso qui chante au micro**, sur « une parodie personnalisée ».
- Désormais : pour parler de ses **parodies / musiques**, j'utilise son perso (`assets/perso/perso_micro.png`), pas un vinyle ni un picto.
  Animation prête : `projects/2026-12-25-noel-parodie/src/perso.py` découpe tête, main, corps et micro, et fabrique 6 ouvertures de bouche ;
  le mouvement est dans `comp.html` du même projet (fonction `c2`).

### 2026-12-26 — retours sur « Noël parodie » (V2 → V4) et « Mes cadeaux de Noël » (V1 → V4)
- Ivan a retiré tous les **décors que j'avais inventés** : le coucher de soleil à palmiers sur « GTA 6 », les deux cadeaux 3D sur fond bleu
  (« Apple Watch / TN »), le traîneau du Père Noël devant la lune, et la composition PS5 + iPhone sur « c'est pas une Play 5 ou un iPhone ».
- Désormais : **pas d'image fournie = facecam seule** (avec un zoom fluide). Le motion design se fait à partir des images d'Ivan
  (calques, relief, lumière, déchirure…), pas avec un décor illustré ajouté pour combler. Si une image manque pour un mot clé
  (ex. la boîte de GTA 6), je le signale à la livraison pour qu'il l'envoie.
- Outils ajoutés : `projects/_commun/facecam.js` (base facecam), `tools/mkcap.py` (sous-titres depuis un texte simple),
  `tools/detourage_isnet.py` (détourage), `tools/verif_finale.py` (contrôle avant envoi).
- Musiques : `musique_noel_parodie.m4a` (33 s, « Un cadeau pour Noël », utilisée sur « Noël parodie », gain 0.269 après nivellement) ;
  `musique_cadeaux_noel.m4a` (23 s, enregistrement d'écran, début muet retiré, utilisée sur « Mes cadeaux de Noël », gain 0.324).
  Noms choisis par moi, pas encore validés par Ivan.

### 2026-12-26 — retours sur « Diomandé », « Gareth Bale » et « Vinícius / Arsenal » (V1 → V2)
- **Sous-titres toujours sous le menton, jamais dessus.** La position des sous-titres ne bouge pas : c'est la facecam qui se cale.
  Le menton est mesuré à chaque image (`tools/menton_mesure.py fr`, puis `tools/menton_lissage.py` → `mentontrack.js`) et reste à
  y ≈ 1030–1050 px (les plus hauts sous-titres commencent à 1052), avec un zoom de base de 1,05 à 1,27 selon le rush ; les zooms d'accent
  grandissent vers le haut, sans faire descendre le menton (`projects/_commun/facecam.js`).
  **Contrôle avant envoi** : `tools/menton_mesure.py out subpng` ne doit signaler aucun passage en facecam.
- **Jamais le même personnage en double dans un insert.** Quand je détoure un joueur pour le faire bouger, je le retire du fond
  (fonction `plate` de `tools/calques_2026-12-25.py`), sinon on voit sa copie derrière. Mouvement relatif ≤ 15 px, et contrôle en taille réelle.
- **Pas de paupières noires** (volets noirs en haut et en bas de l'écran sur « endormi ») : facecam seule.

### 2026-12-30 — retours sur « Vendez-nous Lamine Yamal » (V1 → V2) — images en entier et centrées
- **Inserts : image entière et centrée dans l'écran**, jamais calée en haut avec une grande zone noire vide en bas (Ivan l'a refusé sur
  l'affiche « HERE WE GO » et sur les cinq scores du Barça). Quand l'image n'est pas au format 9:16, je prolonge son **propre décor** en haut
  et en bas (`tools/calques_lib.py` : `ext`, modes `row` et `copy`), sans flou de fond, sans miroir et sans bande noire. Remplace l'habitude
  « image en haut + fondu au noir » des vidéos du 2026-12-25.
- Si un texte de l'image tombe sur les sous-titres, je descends l'image ou je déplace seulement cet élément (cartes de score remontées), jamais les sous-titres.
- « Cristiano président de France Football » : Ivan a remplacé la photo de Mbappé (nouvelle photo : nœud papillon).
- Musiques choisies par moi quand Ivan dit « mets des musiques » : Mbappé–Cristiano (Cristiano), Barça–City (Yamal), Sujet ton énerver (Pitarch),
  Lacrimosa (Messi), Epic musique (Espagne). À confirmer par Ivan.
- Outils : `tools/calques_lib.py` (détourage plein, fond sans le personnage, prolongement du décor), `tools/rendu_complet.sh` (rendu + assemblage + contrôles).

### 2026-12-30 — retours sur « Coupe du monde contre 2e division » (V1 → V2) — blanc entre deux prises
- Ivan a repéré un **blanc de 0,75 s** entre « deuxième division » et « T'acceptes ou pas » : une respiration avait prolongé la fin de la prise,
  et mon contrôle ne l'a pas vu parce que la musique masquait le silence.
- Désormais : la fin d'une prise se cale sur la **dernière voix réelle**, pas sur un souffle, et je contrôle les blancs sur la **voix seule**,
  avant la musique (`tools/verif_blancs.py`). Un blanc « COUPE » de plus de 0,40 s est resserré avant l'envoi.

### 2027-01-01 — retours sur « Bonne année 2027 » (V1 → V2)
- Même avec « carte blanche », Ivan a retiré presque tout ce que j'avais **fabriqué sans image de lui** : calendrier au mur, toque, globe, emploi du temps
  déchiré, ballon sur la tête, grille de ses réactions, maillot, écusson 3D, mur de 52 semaines, son perso avec des pochettes, mur de ses anciennes affiches,
  et les anciennes affiches réutilisées (Mourinho–Pérez, Cristiano, Genesio) avec coupes et ballons ajoutés dessus.
- Désormais : « carte blanche » = zooms fluides, rythme, et animation des **images qu'il fournit pour cette vidéo**. Pas d'objet 3D ni de décor fabriqué pour
  illustrer chaque mot, pas d'affiche d'une ancienne vidéo réutilisée sans qu'il le demande. Sans image : facecam seule.
- Il n'a **pas** retiré : ballons 2026 → 2027 et mois qui s'envolent (début), ballons « 18 », drapeau espagnol et 2 étoiles, champ de commentaire, calendrier du
  31 décembre, commentaires cochés, lâcher de ballons final. Ce n'est pas une règle générale : peu d'objets, seulement sur les moments forts.
- Une **prédiction** (titre, trophée, record) s'illustre avec la photo de référence d'Ivan, entière, sans rien superposer dessus à part des confettis légers.
- **Rush HD par lien Google Drive** : `https://drive.usercontent.google.com/download?id=<ID>&export=download&confirm=t` (plages `curl -r` en parallèle).
  Le rush envoyé dans le chat est compressé en 360×640 : toujours demander le lien Drive avant le montage. Le son du fichier d'origine (DJI Mimo) a **44 ms**
  de retard sur la version du chat (silence de l'encodeur AAC) : comparer les deux sons avant de réutiliser des coupes.

### 2027-01-01 — retours sur « Bonne année 2027 » (V2 → V3)
- **Ivan n'est détouré que lorsqu'un fond passe derrière lui** (ex. le drapeau d'Espagne). Partout ailleurs : aucun détourage, donc zooms à plat (pas de zoom
  « en relief »), et les objets posés au mur (ballons, calendrier) restent dans les zones libres autour de sa tête, sans jamais passer derrière ni devant elle.
- Photo plus courte que l'écran : si elle se termine proprement (pieds visibles), on prolonge son décor avec une texture **nette** tissée depuis la photo
  (exemple : `src/photos.py` du projet, photo des 1000 buts).

### 2027-01-01 — retours sur « Bonne année 2027 » (V3 → V4) — fond neutre
- Ivan a refusé la photo du Real posée sur une **pelouse et une tribune refabriquées** : « je ne veux pas un terrain redessiné en fond, un truc neutre normal ».
- Désormais : quand une photo ne remplit pas l'écran et que son décor ne se prolonge pas naturellement, elle est montrée **entière, pile au centre**
  (horizontal et vertical), sur un **fond neutre uni** (gris très clair, léger dégradé), avec une ombre douce. Rien d'autre : ni décor refabriqué, ni confettis.

### 2027-01-01 — musique de « Bonne année 2027 » (V5)
- `musique_motivacional.m4a` (89,4 s, −12,4 LUFS, son TikTok « Motivacional » de Drew, enregistrement d'écran envoyé par Ivan, début parasite retiré ;
  utilisée sur « Bonne année 2027 », gain 0.351 après nivellement). Nom choisi par moi, pas encore validé par Ivan.
- Morceau qui monte beaucoup : `tools/musique_fond.py <musique> <durée> --constant` (volume sur 3 s identique du début à la fin).
- Changer seulement le son : `assemble.py --video <vidéo déjà assemblée> --audio … --sfx …` reprend l'image sans la réencoder (quelques secondes).

### 2027-01-01 — retours sur « JJ Gabriel au Real » (V1 → V2) — personnage centré
- Ivan a trouvé Gabriel **trop bas** sur l'image du Ballon d'Or (je l'avais descendue pour mettre les sous-titres entre le trophée et le visage).
- Désormais : dans un insert, le personnage est **au centre de l'écran**, jamais poussé vers le bas. Si les sous-titres tombent sur son visage, je remonte
  l'image jusqu'à ce qu'ils passent **sous le menton** (sur le col), et je prolonge le bas de la photo (maillot uni, public flou) en l'étirant peu à peu
  (fonction `bas` de `projects/2027-01-01-jj-gabriel/src/calques.py`).
- « Epic musique » est le nom validé pour `epic_musique.m4a` (« Epic Music ») ; gain 0.182 (le morceau ne monte pas).
- Musique finalement remplacée en V3 : Ivan a préféré `musique_mbappe_cr7.m4a` (« celle où je disais que Mbappé ne dépassera pas Ronaldo »), gain 0.343 avec `--constant`
  (elle monte d'environ 8 dB).
- Quand Ivan désigne une musique par une ancienne vidéo : retrouver la vidéo dans les `captions.json` de `projects/`, puis son morceau dans la liste ci-dessus.
- « Bonne année 2027 » V5 validée par Ivan, rangée dans `exports/ivanzuma/` (les `.mp4` ne sont pas versés sur GitHub).

### 2027-01-01 — retours sur « Endrick / Mourinho » (V1 → V2) — une image ne revient pas
- J'avais remontré l'image du stade sur « il se fracture le pied », avec Endrick mis en avant à la place de Mourinho : Ivan l'a retirée (« ne remets pas l'insert ici »).
- Désormais : **une image ne sert qu'une fois par vidéo**, même si elle contient deux personnages ou si l'éclairage change. La seule exception est une image en
  deux parties qu'Ivan commente lui-même (« en haut », « en bas », règle du 2026-12-07). Sans autre image : facecam avec zooms fluides.

### 2027-01-01 — « Endrick / Mourinho » (V3) — musique triste
- Ivan a trouvé la musique « PSG – Villa » pas adaptée et a demandé « une musique déjà triste que je t'avais donnée ». Proposées : `musique_club_disparu.m4a`
  (lente, la mineur, sombre ; gain 0.355 avec `--constant`) en V3, et `lacrimosa.m4a` (ré mineur, plus dramatique) en variante. Choix à confirmer par Ivan.
