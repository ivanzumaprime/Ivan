#!/usr/bin/env python3
"""Contrôle qualité mesuré d'un rendu (références/11-controle-qualite.md).

  python3 qa.py video.mp4 [--expect 17.6] [--dead 2.0] [--json]

Mesures (images réduites à 90x160, niveaux de gris) :
  G0  le fichier se décode, la durée correspond (--expect), il y a du son et il n'est pas muet
  G1  première image non vide (pas de noir) — la facecam doit être là dès la 1re image
  G2  pas de plus de 3 images noires/plates d'affilée
  G3  pas de « tronçon mort » : plus de --dead s (défaut 2,0) sans changement visible
      (règle Ivanzuma : quelque chose change à l'écran toutes les 1 à 2 s)
  info  cadence des « événements » visuels (pics de différence entre images), loudness (LUFS) et crête
Code de sortie 1 si un G échoue. Les seuils sont des questions, pas des vérités : regarde les images.
"""
import argparse, json, re, subprocess, sys
import numpy as np

ap = argparse.ArgumentParser()
ap.add_argument('video'); ap.add_argument('--expect', type=float); ap.add_argument('--dead', type=float, default=2.0)
ap.add_argument('--fps', type=float, default=30); ap.add_argument('--json', action='store_true')
a = ap.parse_args()

def run(c): return subprocess.run(c, capture_output=True, text=True)
probe = run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration:stream=codec_type,width,height,r_frame_rate', '-of', 'json', a.video])
if probe.returncode: print('G0 FAIL : illisible'); sys.exit(1)
info = json.loads(probe.stdout); dur = float(info['format']['duration'])
has_audio = any(s['codec_type'] == 'audio' for s in info['streams'])
w, h = 90, 160
raw =subprocess.run(['ffmpeg', '-v', 'error', '-i', a.video, '-vf', f'fps={a.fps},scale={w}:{h},format=gray', '-f', 'rawvideo', '-'], capture_output=True).stdout
fr = np.frombuffer(raw, np.uint8).reshape(-1, h, w).astype(np.float32)
n = len(fr)
mean = fr.mean(axis=(1, 2)); std = fr.std(axis=(1, 2))
diff = np.r_[0, np.abs(np.diff(fr, axis=0)).mean(axis=(1, 2))]
flat = (std < 6) | (mean < 12)
res = {'duration': round(dur, 2), 'frames': n, 'fails': [], 'notes': []}

if a.expect and abs(dur - a.expect) > 0.15: res['fails'].append(f'G0 durée {dur:.2f}s ≠ attendu {a.expect:.2f}s')
if not has_audio: res['fails'].append('G0 pas de piste audio')
else:
    eb = run(['ffmpeg', '-nostats', '-i', a.video, '-af', 'ebur128=peak=true', '-f', 'null', '-']).stderr
    I = re.findall(r'I:\s+(-?[\d.]+) LUFS', eb); P = re.findall(r'Peak:\s+(-?[\d.]+) dBFS', eb)
    if I:
        res['lufs'] = float(I[-1]); res['true_peak'] = float(P[-1]) if P else None
        if res['lufs'] < -40: res['fails'].append(f'G0 son quasi muet ({res["lufs"]} LUFS)')
        elif not -17 <= res['lufs'] <= -11: res['notes'].append(f'loudness {res["lufs"]} LUFS (cible réseaux ≈ -14)')
        if res['true_peak'] is not None and res['true_peak'] > -1.0: res['notes'].append(f'crête {res["true_peak"]} dBTP (> -1)')
if flat[0]: res['fails'].append('G1 première image vide/noire (le hook doit être visible dès la 1re image)')
run_ = 0
for i, f in enumerate(flat):
    run_ = run_ + 1 if f else 0
    if run_ == 4: res['fails'].append(f'G2 images plates/noires autour de {i / a.fps:.2f}s')
# tronçons morts : diff sous un seuil adaptatif
thr = max(0.6, float(np.percentile(diff[1:], 20)) * 0.6) if n > 2 else 0.6
still = diff < thr; s0 = None; dead = []
for i, sflag in enumerate(np.r_[still, False]):
    if sflag and s0 is None: s0 = i
    if not sflag and s0 is not None:
        if (i - s0) / a.fps > a.dead: dead.append((s0 / a.fps, i / a.fps))
        s0 = None
for d0, d1 in dead: res['fails'].append(f'G3 rien ne change de {d0:.2f}s à {d1:.2f}s ({d1 - d0:.1f}s)')
# événements : pics de diff (coupes, apparitions)
pk = float(np.percentile(diff[1:], 90)) if n > 10 else 99
ev = [i / a.fps for i in range(1, n - 1) if diff[i] > max(pk, 4) and diff[i] >= diff[i - 1] and diff[i] >= diff[i + 1]]
ev2 = []
for t in ev:
    if not ev2 or t - ev2[-1] > 0.25: ev2.append(t)
res['events'] = [round(t, 2) for t in ev2]
if len(ev2) > 1:
    gaps = np.diff([0] + ev2 + [dur]); res['event_gap_median'] = round(float(np.median(gaps)), 2); res['event_gap_max'] = round(float(gaps.max()), 2)
    if gaps.max() > 3.0: res['notes'].append(f'plus long écart entre deux événements visuels : {gaps.max():.1f}s (vérifie le dynamisme)')
if a.json: print(json.dumps(res, ensure_ascii=False, indent=1))
else:
    print(f"Durée {res['duration']}s · {n} images · LUFS {res.get('lufs')} · crête {res.get('true_peak')}")
    print(f"Événements visuels : {len(ev2)} · écart médian {res.get('event_gap_median', '–')} s · max {res.get('event_gap_max', '–')} s")
    for f in res['fails']: print('FAIL', f)
    for f in res['notes']: print('note', f)
    print('QA OK' if not res['fails'] else 'QA ÉCHEC')
sys.exit(1 if res['fails'] else 0)
