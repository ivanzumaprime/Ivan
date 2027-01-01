#!/usr/bin/env python3
"""ivanzuma-motion-design — assemble le rendu final.
Images de la composition + (optionnel) sous-titres PNG transparents + voix du montage + bruitages calés.

Usage :
  python3 assemble.py --frames out/%04d.jpg --audio cut.mov --out video.mp4 \
      [--subs subpng/sub_%05d.png] [--sfx sfx.json] [--fps 30] [--lufs -14]

sfx.json : [{"file": "../../assets/sfx/insert/insert_01.m4a", "t": 0.96, "gain": 0.8}, ...]
  t = instant de l'IMAGE qui provoque le son. Le script ne décale pas : si le fichier a un temps mort
  au début, recoupe-le ou mesure son pic (voir references/09-synchro-voix-musique-sfx.md).
Voix normalisée en loudnorm (-14 LUFS, -1.5 dBTP), bruitages mixés sans normaliser, limiteur final.
"""
import argparse, json, subprocess, sys

ap = argparse.ArgumentParser()
ap.add_argument('--frames')
ap.add_argument('--audio', required=True)
ap.add_argument('--out', required=True)
ap.add_argument('--subs')
ap.add_argument('--sfx')
ap.add_argument('--fps', default='30')
ap.add_argument('--lufs', default='-14')
ap.add_argument('--crf', default='19')
ap.add_argument('--video', help='vidéo déjà assemblée : son image est reprise telle quelle (sans réencodage), seul le son est refait ; --frames et --subs sont ignorés')
a = ap.parse_args()
if not (a.frames or a.video):
    ap.error('--frames ou --video requis')

if a.video:
    a.subs = None
    cmd = ['ffmpeg', '-v', 'error', '-y', '-i', a.video]
else:
    cmd = ['ffmpeg', '-v', 'error', '-y', '-framerate', a.fps, '-i', a.frames]
vi = 0; n = 1
if a.subs:
    cmd += ['-framerate', a.fps, '-i', a.subs]; si = n; n += 1
cmd += ['-i', a.audio]; ai = n; n += 1
sfx = json.load(open(a.sfx)) if a.sfx else []
for s in sfx:
    cmd += ['-i', s['file']]
fc = []
if a.video:
    pass
elif a.subs:
    fc.append(f'[{vi}:v][{si}:v]overlay=0:0:format=auto,format=yuv420p[vv]')
else:
    fc.append(f'[{vi}:v]format=yuv420p[vv]')
fc.append(f'[{ai}:a]loudnorm=I={a.lufs}:TP=-1.5:LRA=11,aresample=48000[voice]')
mix = ['[voice]']
for k, s in enumerate(sfx):
    ms = int(round(float(s['t']) * 1000))
    fc.append(f'[{ai + 1 + k}:a]adelay={ms}:all=1,volume={s.get("gain", 0.8)},aresample=48000[s{k}]')
    mix.append(f'[s{k}]')
fc.append(f'{"".join(mix)}amix=inputs={len(mix)}:duration=first:normalize=0,alimiter=limit=0.8:level=false[a]')
cmd += ['-filter_complex', ';'.join(fc), '-map', f'{vi}:v' if a.video else '[vv]', '-map', '[a]']
cmd += ['-c:v', 'copy'] if a.video else ['-c:v', 'libx264', '-preset', 'slow', '-crf', a.crf, '-profile:v', 'high',
        '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709']
cmd += ['-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-shortest', a.out]
r = subprocess.run(cmd)
if r.returncode:
    sys.exit(r.returncode)
print('OK', a.out)
