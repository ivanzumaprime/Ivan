# 04 — Caméra virtuelle, parallaxe 2.5D, 3D

Sources : iart-ai `shot-composition` (langage caméra, une intention par plan), HyperFrames `motion.md`
(mécanismes : zoom/pan sur un conteneur, orbite lente 3–5°/s), charlie947 `title-sequence-3d` et `motion-effects`
(perspective shift, logos qui remplissent leur carte), VisualxIntelligence (`photo-parallax`, `img2threejs`,
`threejs-scene-fx`, notes de look-dev), Remotion (3D, transformations individuelles). Code : `lib/motion.js`.

## 1. Langage de caméra

| Mouvement | Effet | Réglage de départ |
|---|---|---|
| Poussée (push-in) | intimité, insistance | échelle 1 → 1,08–1,15 en 0,8–2 s, `M.E.move` |
| Recul (pull-out) | révélation du contexte | 1,15 → 1 |
| Panoramique | parcourir une image large (équipe, tableau) | x de 0 à −(largeur−1080), `M.E.move` |
| Suivi | garder un objet en mouvement cadré | caméra = position de l'objet décalée vers l'avant |
| Orbite lente | donner du volume à un décor 3D | 3–5° par seconde, linéaire |
| Parallaxe | vendre la profondeur | calques à vitesses différentes (03 §4) |

**Une intention par plan** : jamais poussée + pano + rotation en même temps. Sur la facecam : cadre stable + dérive
lente (`M.faceDrift`) et **un seul zoom d'accent fluide** sur la phrase la plus forte (règle 2026-11-23).
Le zoom se fait toujours sur un **conteneur** autour de l'image, jamais sur l'élément média lui-même.

## 2. La caméra unique (rig) et la parallaxe

```js
// une caméra pour toute la compo, des calques avec une profondeur z
const cam = { x: M.kf(t,[[t0,0],[t0+2,-60]],M.E.move), y: 0, s: M.kf(t,[[t0,1],[t0+2,1.08]],M.E.move), rot: 0 };
$('bg').style.transform  = M.layerTransform(cam, 0.2);   // fond : bouge peu
$('mid').style.transform = M.layerTransform(cam, 0.6);   // logo / terrain
$('fg').style.transform  = M.layerTransform(cam, 1.2);   // joueur détouré : bouge le plus
```
Pourquoi : un seul jeu de keyframes, des proportions physiquement cohérentes, et changer la caméra change tout le plan.

## 3. Parallaxe 2.5D d'une photo (sans modèle d'IA)

Quand Ivan fournit une photo et le même joueur détouré (PNG) :
1. **Fond** = la photo entière, agrandie de 6 %, floutée 2–4 px, légèrement assombrie (z 0,2).
2. **Trou** : facultatif — si le détourage laisse voir son double dans le fond, flouter plus fort le fond (8–12 px)
   ou poser un dégradé sombre derrière le sujet.
3. **Sujet** = le PNG détouré, aligné exactement sur sa position dans la photo (z 1,0–1,2), avec un léger halo.
4. Caméra : poussée lente + petit déplacement latéral (30–60 px) sur 1,5–2,5 s.
Sans PNG détouré : un vrai effet de profondeur demande une carte de profondeur (Depth Anything / Depth Pro, pipeline
`tools/photo-parallax` de VisualxIntelligence) — modèles non joignables depuis l'environnement cloud actuel.
Alternative honnête : Ken Burns doux (1–3 %), ou découper la photo en bandes (premier plan = bas de l'image).

## 4. 3D en CSS (le plus fiable dans ce moteur)

- Parent : `perspective: 1100–1600px` (petit = déformation forte, grand = discret). Enfant : `transform-style: preserve-3d`.
- **Carte qui se retourne** : deux faces en `backface-visibility:hidden`, la 2e en `rotateY(180deg)` → `FX.flipCard`.
- **Inclinaison « perspective shift »** (charlie947) : la carte arrive en `rotateY(-25°)` et se redresse à −4° avec un
  très léger roulis (1–2°) pendant le maintien → profondeur sans gadget.
- **Logo 3D par épaisseur** (`M.logo3d`) : 12–16 copies du PNG en `translateZ` négatif de plus en plus sombres = tranche
  du logo ; au-dessus, un reflet balayé masqué par la forme du logo (`mask:url(logo)`) ; rotation Y avec dépassement à
  l'entrée puis oscillation ±14°. Le logo doit **remplir son emplacement** et venir du vrai fichier fourni.
- Ne jamais déformer la géométrie d'une marque (pas d'écrasement ni de cisaillement d'un logo de club).

## 5. Vraie 3D (Three.js) — pour les génériques et décors

Quand : générique cinématique (rue de nuit avec enseignes aux couleurs des clubs, stade stylisé, trophée qui tourne).
- Installer une version figée en local (`npm i three@<version>` dans le dossier du projet ; le CDN n'est pas joignable
  depuis l'environnement cloud) et la charger par chemin de fichier.
- Rendu piloté par `seek(t)` : `renderer.render(scene, camera)` après avoir posé la caméra et les objets à partir de `t`
  uniquement ; pluie/poussière à graine fixe ; `preserveDrawingBuffer: true` pour la capture.
- Logos : dessiner le PNG fourni sur une `CanvasTexture`, plan éclairé, bloom léger (jamais cramé).
- Pièges (look-dev VisualxIntelligence) : nettoyer les NaN avant le bloom (un pixel faux devient une tache) ; calculer
  les phases d'oscillateurs en JS double précision modulo 2π ; caméra = un seul travelling lent, pas de secousse.
- Vérifier sur 3 instants que les enseignes se lisent sur téléphone et que rien de reflété ne passe derrière un titre.

## 6. Caméra et facecam : les transitions caméra

- **Punch-in** (dans une même prise) : coupe sèche sur un cadrage 1,15–1,25× — à réserver aux jump cuts du nettoyage,
  pas comme effet systématique.
- **Zoom à travers** un objet de la compo (un logo, un médaillon) qui grandit jusqu'à devenir l'insert : voir 05.
- **Secousse d'impact** (`M.shake`) sur la caméra facecam au moment d'un insert choc (score humiliant, tampon) :
  10–18 px, 0,3–0,4 s, amortie ; jamais plus d'une ou deux fois par vidéo.
