# 09 — Synchronisation : voix, musique, bruitages

Sources : VisualxIntelligence `talking-head-b-roll` (timing lead/sync/wait par élément, 6 images d'avance),
`docs/techniques.md` (une seule timeline, grille de beat sans dérive, son placé par son pic), HyperFrames `sound.md`
(effets avec une cause, niveaux, −14 LUFS), iart-ai `beat-sync-editing` (BPM → images, phrases, J/L-cut), règles
Ivanzuma (bruitages d'insert du 2026-11-27, pas de musique). Implémentations : `scripts/assemble.py`, `M.beat`.

## 1. La voix est l'horloge

Les vidéos Ivanzuma sont parlées : **la voix commande**. Toutes les ancres viennent des mots horodatés de la
transcription, recalculés **après les coupes** (temps de la vidéo finale).

| Timing | Pour | Règle |
|---|---|---|
| **Lead** (≈ 6 images = 0,2 s avant le mot) | contexte que l'œil peut préparer : fond, carte vide, axes, logo d'une équipe dont on parle | la structure peut précéder |
| **Sync** (sur le mot) | fait nouveau : chiffre, score, nom révélé, valeur finale | l'info est LISIBLE ou posée sur le mot, pas seulement « commence » |
| **Wait** (sur le mot qui révèle) | chute, négation, verdict, réponse retenue | rien ne trahit la réponse avant |

Exemple : « il se mange un 4-1 contre le Danemark » → l'insert du score tombe en coupe sèche sur « 4-1 » (sync), pas
sur « mange ». Un nom de joueur : l'image arrive sur le nom (sync) ; son club peut arriver 0,2 s avant (lead).

Écrire le plan comme un tableau : `t · mot · traitement A/B/C · effet · timing · raison`. Toutes les fonctions de
compo lisent ces mêmes temps (une seule timeline pour l'image et les sons).

## 2. Bruitages

- **Règle Ivanzuma** : à chaque insert d'image plein écran qui illustre un propos simple, un des 3 sons
  `assets/sfx/insert/insert_0{1,2,3}.m4a` pile sur l'apparition, en variant (jamais deux fois le même d'affilée).
- Whoosh : sur une transition rapide (whip, zoom-through, grande carte qui passe vite). Impact : sur un mot fort,
  un tampon, un score. Pop : badge/chiffre qui se pose. Montée → impact : une seule fois, sur la chute.
- Chaque son a une cause à l'écran. Trop de sons = gabarit. Alterner 2–3 prises d'un son répété.
- **Placer le pic, pas le début du fichier** : la lumière arrive avant le son ; le pic tombe sur l'image ou 1 image
  après (jamais avant). Les sons d'insert du dépôt sont recoupés pour démarrer sans silence (début ≈ pic).
  Pour un autre son : mesurer le pic (`ffmpeg -af astats` ou une enveloppe numpy) et décaler `t` d'autant.
- Seuls les bruitages fournis par Ivan (`assets/sfx/`) sont utilisés ; pas de sons synthétisés « bip ».

## 3. Musique

Aucune musique dans le rendu : Ivan l'ajoute dans l'application au moment de poster. Si un jour une piste est fournie
(parodie, edit) : la musique devient l'horloge.
- Images par beat = `(60 / BPM) × fps` ; calculer chaque beat depuis son index (`M.beat(n, bpm, offset)`), ne jamais
  additionner des beats arrondis (dérive de 2 images en 32 beats à 128 BPM).
- Couper sur les **phrases** (2/4/8 beats), changer de mise en page sur la mesure, accents sur la croche.
- Arc : installation (plans longs) → développement (plans qui raccourcissent) → climax (1–2 beats, le plus gros visuel
  sur le drop) → résolution (un maintien).
- Allonger une scène par beats entiers, jamais par fractions.

## 4. Niveaux et contrôle

- Voix normalisée à −14 LUFS (réseaux), crête vraie ≤ −1 dBTP : `assemble.py` fait `loudnorm` + limiteur sans
  remontée automatique (`alimiter … level=false`).
- Un bruitage passe 3–6 dB au-dessus du fond ; il ne doit jamais masquer un mot.
- Vérifier sur le rendu : `qa.py` donne LUFS et crête. On n'entend pas : le dire dans la note de livraison
  (« niveaux mesurés, pas écoutés »).
- Montage : J-cut (le son du plan suivant arrive 4–12 images avant) et L-cut (le son déborde 12–24 images) ne
  s'appliquent pas à la voix d'Ivan (jamais décalée) mais aux bruitages d'un insert vidéo.
