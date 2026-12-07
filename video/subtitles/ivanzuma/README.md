# Sous-titres Ivanzuma — style de référence

Style officiel de sous-titres pour tous les montages Ivanzuma (capitales en police **Milker**, contour noir, halo de couleur, entrées/sorties avec flou horizontal).

| Fichier | Rôle |
| --- | --- |
| `CONSIGNE.md` | Consigne complète (texte, synchro, réglages, animation, contrôle) |
| `preset.js` | **Preset unique** : police, tailles, position, couleurs, halo, timings |
| `overlay.html` | Moteur de rendu (canvas, halo → ombre → trait → remplissage) |
| `render.js` | Rend une séquence PNG transparente (Playwright) |
| `burn.sh` | Incruste les sous-titres sur un montage |
| `reference/reference.mov` | Vidéo de référence (1080×1920, 30 i/s, 20,6 s) |
| `reference/captions_reference.json` | Exemple de fichier de sous-titres / test |

## Utilisation

```bash
./burn.sh montage.mp4 captions.json sortie.mp4
```

## Format `captions.json`

```json
{ "groups": [
  { "start": 0.20, "end": 0.62, "lines": [
    { "words": [{ "t": "LE" }] },
    { "start": 0.30, "words": [{ "t": "FILS" }] } ] },
  { "start": 0.63, "end": 1.30, "lines": [
    { "words": [{ "t": "DE" }, { "t": "CRISTIANO", "c": "vert" }] } ] }
]}
```

- Temps en secondes, calés sur l'audio **après** les coupes.
- Groupes de 1–2 mots (3 max), une ou deux lignes ; `start` d'une ligne = arrivée de la 2e ligne.
- Couleurs : `blanc` (défaut), `jaune`, `cyan`, `vert`, `magenta`, `rouge`, `or`, `orange`, `violet`, `menthe`, `bleuciel` — code couleur dans `CONSIGNE.md`, la majorité en blanc.
- Optionnel : `punch: true` (arrivée en grand + rebond) et `scale` (grossir), sur un groupe ou une ligne.
- Optionnel par groupe : `x`, `y` (fractions du cadre) pour dégager le visage, `tilt` (degrés).

## Police

- **Milker** (`fonts/Milker.otf`) — police principale, la plus proche de la référence. Licence : voir `fonts/Milker-LICENCE.txt` (usage personnel gratuit, licence commerciale à acheter sur brandsemut.com pour les vidéos monétisées).
- **Montserrat** (`fonts/Montserrat-VF.ttf`, licence libre OFL) — police de secours, utilisée automatiquement pour les caractères absents de Milker (ex. `Œ`).
