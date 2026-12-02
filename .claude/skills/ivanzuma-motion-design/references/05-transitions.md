# 05 — Transitions cinématographiques

Sources : HyperFrames `motion-doctrine` (loi du vecteur, le courant, porteurs, causalité, signe du Z),
`cut-the-curve` (catalogue chiffré : cut-the-curve, zoom-through, inverse, cascade, rack-focus, nudge),
`motion.md` (« transitions avec une cause » mesurées), iart-ai `beat-sync-editing` (raccord, J/L-cut, whip, rampes),
charlie947 (objet qui devient un autre). Implémentations : `M.cutTheCurve / zoomThrough / whip / iris / wipe / dip`,
`FX.frameIn / frameOut`.

## 1. La loi du vecteur (à vérifier pour chaque raccord)

Comment A sort décide comment B entre : **même axe, même sens, même vitesse, coupe en plein mouvement des deux côtés**.
- Axe : x reste x, y reste y, z reste z.
- Sens sur Z = signe de la variation d'échelle : grandir = pousser (avancer), rétrécir = tirer (reculer). Erreur n°1 :
  une sortie qui recule suivie d'une entrée « grandit depuis petit » (le défaut des pops) = vecteur inversé.
- Vitesse : sortie `power4.in` + entrée `power4.out` de même distance et durée (les deux moitiés d'un `inOut`).
- Phase : la coupe tombe en plein mouvement ; se reposer avant la coupe ou partir de l'arrêt après = temps mort.
- Zéro chevauchement : une seule des deux scènes visible à chaque image (une coupe n'est pas un fondu).

**Le courant** : une direction dominante par vidéo (défaut gauche). Les autres vecteurs ont un sens réservé :
vers le haut = élévation/conclusion ; avancer en Z = creuser la même idée ; reculer en Z = arrivée de quelque chose de
plus gros ; explosion d'échelle = on quitte un monde. Pas de ping-pong sans cause (un tir, un tacle, un clic).

**Porteurs** : l'œil suit des objets. Le meilleur raccord passe un objet concret d'un plan à l'autre (le ballon, le
logo, le médaillon qui devient l'insert, la carte qui se range). **Causalité** : chaque mouvement est lancé par le
précédent (impact → recul → révélation) ; l'effet commence sur l'image de la cause, pas « un peu après ».

## 2. Facecam ↔ insert (le cas le plus fréquent chez Ivanzuma)

| Transition | Construction | Quand |
|---|---|---|
| **Iris depuis un point** | `clip-path: circle()` qui s'ouvre depuis l'objet/le mot en 0,15–0,25 s (`M.iris`) | l'insert « sort » d'une petite compo ou d'un point de la facecam |
| **Coupe sèche + impact** | insert à 100 % sur le mot, flash blanc 0,1 s à 50 %, secousse 0,3 s (`FX.impact`) | score, verdict, image choc |
| **Volet directionnel** | `clip-path: inset()` dans le sens du courant, 0,2–0,3 s, `M.E.enter` | enchaînement neutre |
| **Whip** | sortie floue qui accélère + arrivée floue qui se nettoie en ~0,13 s (`M.whip`) | énergie, saut d'une idée à l'autre |
| **Cut-the-curve** | course partielle ~12 % du cadre (130 px de large), fondu terminé à 25–30 % du trajet, entrée qui s'allume à 0,35 d'opacité en cours de route (`M.cutTheCurve`) | défaut entre deux inserts |
| **Objet qui devient le monde** | une carte/pastille grandit au-delà du cadre en 0,65 s `inOut`, son rayon diminue, l'entourage floute 15 px et s'efface | ouvrir un dossier, entrer dans une image |
| **Morph** | un conteneur s'élargit pour devenir le suivant (0,2 s `power3.out`) avec flou horizontal 12 → 0 | médaillon → carte, pastille → bandeau |
| **Inondation de couleur** | l'objet héros reste, tout le fond change de couleur en 0,4 s `inOut` | changement de camp/équipe |
| **Dip cut** | la sortie s'assombrit de ~40 % pendant 3 images puis coupe franche (`M.dip`) | coupe voulue, sérieuse |
| **Rack focus** | pic de flou 8–12 px (≤ 16) qui cache une coupe d'une image, légère respiration d'échelle 1,06 | changement d'état d'une même surface, ≤ 1 fois / 8 s |
| **Échange par flou** | sortie : opacité → 0 + flou 8 px en 0,13–0,2 s ; entrée : flou → 0 en 0,13 s ; le fond ne coupe pas | deux infos sur le même fond |

Retour à la facecam : sortie de l'insert dans le sens du courant (whip, volet) ou **flou vers le haut** (`blurUp`) ;
la facecam ne fait pas d'entrée (elle est « dessous »), elle peut juste recevoir 2–3 % de zoom d'accent.

## 3. Texte ↔ texte (titres, mots choc)

- **Zoom-through** (avant) : sortie 1 → 1,2 + flou 0 → 10 px + opacité 1 → 0,15 en 0,2 s `power3.in` (l'opacité dans son
  propre tween linéaire) ; échange à l'image de flou max ; entrée 0,75 → 1 en 0,5 s `expo.out`. Titres courts seulement.
- **Zoom-through inverse** (arrivée) : sortie 1 → 0,8, entrée surdimensionnée 1,25 → 1. Pour la chute / le verdict.
- Flou max : 10 px pour du texte (20 px le rend illisible = bug), 18–20 px pour une surface plein cadre.
- **Cascade de mots** : chaque mot sort en `power4.in` 0,34 s avec 22 ms de décalage ; les nouveaux mots arrivent en
  cours de trajet (opacité 0,35), écarts 0,05 s × 0,84. Pré-placer les mots invisibles avant leur départ.

## 4. Budget et choix

- 2 à 4 familles de transitions par vidéo, répétées ; les morphs faits main ne comptent pas.
- Au plus un tiers des raccords entre plans en coupe sèche ; jamais de fondu enchaîné entre deux mondes.
- Retours d'Ivan type : « trop rapide » → ralentir zooms et panos à 0,7× seulement ; « ça fait diapo » → entrer dans le
  plan suivant par un objet à l'écran, couper un mouvement en plein vol ; « les titres bougent » → les poser puis
  immobiles jusqu'à la sortie.

## 5. Rampes de vitesse (sur des images vidéo fournies)

Ralentir vers l'impact (jusqu'à 25 %), l'impact tombe sur le temps fort, puis retour à 100 % : 0–20 i 100 %, 20–28 i
→ 25 %, 28 impact, 28–40 i → 100 %. Garder le même flou de mouvement pendant la rampe sinon le ralenti saccade.
Dans ce moteur : `setFrame` d'une séquence d'images extraites avec un index de temps remappé (`M.kf` sur l'index).
