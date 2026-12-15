#!/usr/bin/env python3
"""Carte de profondeur (+ masque du personnage) d'une image d'Ivan, pour animer une caméra 2.5D
(orbite, crane, travelling…) sans rien inventer : les pixels restent ceux de l'image, seule la caméra bouge.

Modèles (releases GitHub, dans ~/.cache/ivan-models/) :
  depth_anything_v2_vitb.onnx  ← github.com/fabio-sim/Depth-Anything-ONNX/releases/download/v2.0.0/
  isnet-anime.onnx             ← github.com/danielgatis/rembg/releases/download/v0.0.0/  (personnages dessinés)

Usage : python3 profondeur.py image.png sortie_depth.png [sortie_masque.png]
Profondeur en PNG 16 bits : 65535 = le plus proche, 0 = le plus loin.
La profondeur est calculée sur des tuiles carrées qui se chevauchent (le modèle travaille en 518x518),
recalées entre elles, puis lissée en gardant les bords, et les silhouettes proches sont un peu élargies
(les étirements de la 3D tombent alors dans le décor, pas sur le personnage).
"""
import sys, os, numpy as np, onnxruntime as ort
from PIL import Image, ImageFilter

MD = os.path.expanduser('~/.cache/ivan-models')
src, out = sys.argv[1], sys.argv[2]
out_mask = sys.argv[3] if len(sys.argv) > 3 else None
im = Image.open(src).convert('RGB'); W, H = im.size
arr = np.asarray(im).astype(np.float32) / 255

sess = ort.InferenceSession(f'{MD}/depth_anything_v2_vitb.onnx', providers=['CPUExecutionProvider'])
mean = np.array([0.485, 0.456, 0.406], np.float32); std = np.array([0.229, 0.224, 0.225], np.float32)

def run(crop):
    h, w = crop.shape[:2]
    x = np.asarray(Image.fromarray((crop * 255).astype(np.uint8)).resize((518, 518), Image.BICUBIC)).astype(np.float32) / 255
    x = ((x - mean) / std).transpose(2, 0, 1)[None]
    d = sess.run(None, {sess.get_inputs()[0].name: x})[0][0]
    return np.asarray(Image.fromarray(d.astype(np.float32)).resize((w, h), Image.BICUBIC))

# 1) passe globale (image entière écrasée en carré) : donne l'échelle commune
glob = run(arr)
# 2) tuiles carrées verticales qui se chevauchent (détail), recalées sur la passe globale (a*d+b)
S = min(W, H); n = int(np.ceil((max(W, H) - S) / (S * 0.5))) + 1
acc = np.zeros((H, W), np.float32); wsum = np.zeros((H, W), np.float32)
for i in range(n):
    if H >= W:
        y0 = int(round(i * (H - S) / max(1, n - 1))); sl = (slice(y0, y0 + S), slice(0, W))
    else:
        x0 = int(round(i * (W - S) / max(1, n - 1))); sl = (slice(0, H), slice(x0, x0 + S))
    d = run(arr[sl]); g = glob[sl]
    A = np.vstack([d.ravel(), np.ones(d.size)]).T
    a, b = np.linalg.lstsq(A, g.ravel(), rcond=None)[0]
    d = a * d + b
    # poids en cloche pour fondre les tuiles
    ly = np.hanning(d.shape[0] + 2)[1:-1][:, None]; lx = np.hanning(d.shape[1] + 2)[1:-1][None, :]
    w = (ly * lx + 1e-3).astype(np.float32)
    acc[sl] += d * w; wsum[sl] += w
depth = acc / wsum
lo, hi = np.percentile(depth, 1), np.percentile(depth, 99.5)
depth = np.clip((depth - lo) / (hi - lo), 0, 1)

# 3) masque du personnage (isnet-anime), sert à garder le personnage d'un seul bloc devant le décor
mask = None
try:
    ms = ort.InferenceSession(f'{MD}/isnet-anime.onnx', providers=['CPUExecutionProvider'])
    x = np.asarray(im.resize((1024, 1024), Image.BILINEAR)).astype(np.float32) / 255
    x = ((x - mean) / 1.0).transpose(2, 0, 1)[None]
    m = ms.run(None, {ms.get_inputs()[0].name: x})[0][0, 0]
    m = (m - m.min()) / (m.max() - m.min() + 1e-6)
    mask = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).resize((W, H), Image.BILINEAR)).astype(np.float32) / 255
except Exception as e:
    print('masque indisponible :', e)

# 4) lissage qui garde les bords + silhouettes proches élargies de quelques px (max-filter)
dimg = Image.fromarray((depth * 255).astype(np.uint8))
dimg = dimg.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(2.2))
depth = np.asarray(dimg).astype(np.float32) / 255
Image.fromarray((depth * 65535).astype(np.uint16)).save(out)
if out_mask and mask is not None:
    Image.fromarray((mask * 255).astype(np.uint8)).save(out_mask)
print('OK', out, f'{W}x{H}', f'{n} tuiles')
