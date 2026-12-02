#!/usr/bin/env python3
"""Planche contact d'une vidéo (ou d'un dossier d'images) à des instants donnés, avec le temps écrit.

  python3 sheet.py video.mp4 sheet.jpg --at 0,0.5,1.2,3 [--cols 6] [--w 216]
  python3 sheet.py video.mp4 sheet.jpg --every 0.5            # une image toutes les 0,5 s
  python3 sheet.py video.mp4 strip.jpg --around 4.2           # coupe : -0,2 s … +0,2 s image par image
  python3 sheet.py video.mp4 phone.jpg --every 1 --w 360      # contrôle lisibilité « téléphone » (360 px)
  python3 sheet.py frames_dir sheet.jpg --at 0,1,2 --fps 30   # dossier 0000.jpg…
"""
import argparse, os, subprocess, tempfile
from PIL import Image, ImageDraw

ap = argparse.ArgumentParser()
ap.add_argument('src'); ap.add_argument('out')
ap.add_argument('--at'); ap.add_argument('--every', type=float); ap.add_argument('--around', type=float)
ap.add_argument('--cols', type=int, default=6); ap.add_argument('--w', type=int, default=216)
ap.add_argument('--fps', type=float, default=30)
a = ap.parse_args()

def duration(p):
    return float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', p], capture_output=True, text=True).stdout.strip() or 0)

isdir = os.path.isdir(a.src)
if a.at:
    times = [float(x) for x in a.at.split(',')]
elif a.every:
    d = duration(a.src) if not isdir else len(os.listdir(a.src)) / a.fps
    times = [round(i * a.every, 3) for i in range(int(d / a.every) + 1)]
elif a.around is not None:
    times = [round(a.around + k / a.fps, 4) for k in range(-6, 7)]
else:
    raise SystemExit('--at, --every ou --around')

tmp = tempfile.mkdtemp()
ims = []
for t in times:
    if isdir:
        p = os.path.join(a.src, f'{int(round(t * a.fps)):04d}.jpg')
        if not os.path.exists(p): continue
    else:
        p = os.path.join(tmp, f'{t:.3f}.jpg')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(t), '-i', a.src, '-frames:v', '1', p])
        if not os.path.exists(p): continue
    im = Image.open(p).convert('RGB'); h = int(im.height * a.w / im.width)
    ims.append((t, im.resize((a.w, h))))
if not ims: raise SystemExit('aucune image')
h = ims[0][1].height; cols = min(a.cols, len(ims)); rows = (len(ims) + cols - 1) // cols
sheet = Image.new('RGB', (cols * a.w, rows * (h + 22)), 'white'); d = ImageDraw.Draw(sheet)
for i, (t, im) in enumerate(ims):
    x, y = (i % cols) * a.w, (i // cols) * (h + 22)
    sheet.paste(im, (x, y + 22)); d.text((x + 4, y + 5), f'{t:.2f}s', fill='black')
sheet.save(a.out, quality=88)
print('OK', a.out, len(ims), 'images')
