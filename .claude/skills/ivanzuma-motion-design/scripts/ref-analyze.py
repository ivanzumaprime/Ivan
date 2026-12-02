#!/usr/bin/env python3
"""Analyse d'une vidéo de référence (références/10-reference-video.md).

  python3 ref-analyze.py ref.mp4 ref_analyse/ [--scene 0.3] [--every 0.5]

Écrit dans ref_analyse/ :
  report.md        durée, résolution, coupes détectées, durée des plans (médiane, min, max),
                   énergie de mouvement par demi-seconde, trous (> 1,5 s sans coupe ni mouvement fort)
  sheet_all.jpg    une image toutes les --every s (avec le temps)
  cuts.jpg         chaque coupe : image juste avant / juste après
  frames/          les images extraites (pour les regarder une par une avec Read)
La machine mesure le RYTHME. La GRAMMAIRE (comment entrent les titres, quelles transitions, quelles
courbes) se lit sur les planches : décris-la et marque ce qui est mesuré vs estimé.
"""
import argparse, json, os, re, subprocess
import numpy as np
from PIL import Image, ImageDraw

ap = argparse.ArgumentParser()
ap.add_argument('video'); ap.add_argument('out')
ap.add_argument('--scene', type=float, default=0.3); ap.add_argument('--every', type=float, default=0.5)
a = ap.parse_args()
os.makedirs(os.path.join(a.out, 'frames'), exist_ok=True)
run = lambda c: subprocess.run(c, capture_output=True, text=True)
info = json.loads(run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration:stream=width,height,r_frame_rate,codec_type', '-of', 'json', a.video]).stdout)
dur = float(info['format']['duration']); vs = [s for s in info['streams'] if s['codec_type'] == 'video'][0]
num, den = map(float, vs['r_frame_rate'].split('/')); fps = num / den
# coupes
sc = run(['ffmpeg', '-i', a.video, '-vf', f"select='gt(scene,{a.scene})',showinfo", '-f', 'null', '-']).stderr
cuts = [float(x) for x in re.findall(r'pts_time:([\d.]+)', sc)]
shots = np.diff([0] + cuts + [dur]) if True else []
# énergie de mouvement
W, H = 90, 160
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', a.video, '-vf', f'fps=30,scale={W}:{H},format=gray', '-f', 'rawvideo', '-'], capture_output=True).stdout
fr = np.frombuffer(raw, np.uint8).reshape(-1, H, W).astype(np.float32)
diff = np.r_[0, np.abs(np.diff(fr, axis=0)).mean(axis=(1, 2))]
bins = [round(float(diff[int(i * 15):int(i * 15) + 15].mean()), 2) for i in range(int(len(diff) / 15))]
# planches
def grab(t, name):
    p = os.path.join(a.out, 'frames', name)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{max(0, t):.3f}', '-i', a.video, '-frames:v', '1', '-vf', 'scale=270:-2', p]); return p
def sheet(items, out, cols=6):
    ims = [(lbl, Image.open(p)) for lbl, p in items if os.path.exists(p)]
    if not ims: return
    w, h = ims[0][1].size; rows = (len(ims) + cols - 1) // cols
    S = Image.new('RGB', (cols * w, rows * (h + 20)), 'white'); d = ImageDraw.Draw(S)
    for i, (lbl, im) in enumerate(ims):
        x, y = (i % cols) * w, (i // cols) * (h + 20); S.paste(im, (x, y + 20)); d.text((x + 3, y + 4), lbl, fill='black')
    S.save(out, quality=85)
every = [(f'{t:.2f}s', grab(t, f'e_{t:07.2f}.jpg')) for t in np.arange(0, dur, a.every)]
sheet(every, os.path.join(a.out, 'sheet_all.jpg'))
cutimgs = []
for c in cuts[:40]:
    cutimgs += [(f'{c - 1 / fps:.2f}s avant', grab(c - 1.5 / fps, f'c_{c:07.2f}_a.jpg')), (f'{c:.2f}s après', grab(c + 0.5 / fps, f'c_{c:07.2f}_b.jpg'))]
sheet(cutimgs, os.path.join(a.out, 'cuts.jpg'), cols=6)
gaps = []
last = 0.0
for c in cuts + [dur]:
    if c - last > 1.5: gaps.append((round(last, 2), round(c, 2)))
    last = c
with open(os.path.join(a.out, 'report.md'), 'w') as f:
    f.write(f'# Analyse de référence — {os.path.basename(a.video)}\n\n')
    f.write(f'- Durée {dur:.2f} s · {vs["width"]}x{vs["height"]} · {fps:.2f} i/s\n')
    f.write(f'- Coupes détectées (seuil scène {a.scene}) : {len(cuts)} → ' + ', '.join(f'{c:.2f}' for c in cuts) + '\n')
    if len(shots):
        f.write(f'- Durée des plans : médiane {np.median(shots):.2f} s · min {shots.min():.2f} · max {shots.max():.2f}\n')
    f.write(f'- Énergie de mouvement par 0,5 s (diff moyenne) : {bins}\n')
    f.write(f'- Plans de plus de 1,5 s (à regarder : y a-t-il du mouvement dedans ?) : {gaps}\n\n')
    f.write('## À remplir en regardant les planches (mesuré / estimé)\n\n- Rythme :\n- Transitions (comment une scène devient la suivante) :\n- Texte (taille, graisse, entrée/sortie) :\n- Couleur et lumière :\n- Mouvements de caméra :\n- L\'idée qui porte la vidéo :\n- Ce que je reprends pour Ivanzuma / ce que je ne reprends pas :\n')
print('OK', a.out, f'{len(cuts)} coupes')
