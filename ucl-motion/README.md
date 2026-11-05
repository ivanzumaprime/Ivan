# UCL Motion — 33 s

Animation motion design 9:16 (1080×1920, 30 fps) en JavaScript pur, rendue en MP4.

- `index.html` — moteur d'animation déterministe (`window.frame(t)`):
  - **WebGL2 scène** : caméra virtuelle (zoom / pan / rotation), flou radial et directionnel,
    9 transitions shader : bris de verre Voronoï, glitch RGB, morph liquide, onde de choc,
    vortex, mosaïque, brûlure, iris lumineux, zoom-through.
  - **WebGL2 post** : bloom sur chaîne de mipmaps, god rays volumétriques, aberration chromatique,
    *impact frames* façon anime, grain, vignette.
  - **Canvas 2D** : typographie en particules (« HALA MADRID » qui se forme puis explose),
    confettis 3D, gerbes d'étincelles, speed lines manga, lens flares anamorphiques,
    tableau des scores néon + compteur, slam « GOLAZO », HUD.
- `audio.js` — bande-son 100 % synthétisée (120 BPM) calée sur les coupes.
- `render.js` — rendu image par image via Playwright → ffmpeg.

```bash
node audio.js soundtrack.wav
node render.js video_noaudio.mp4 30
ffmpeg -i video_noaudio.mp4 -i soundtrack.wav -c:v copy -c:a aac -b:a 256k -shortest ucl_motion.mp4
```

Ouvrir `index.html` via un serveur local (`npx serve .`) pour l'aperçu en temps réel.
