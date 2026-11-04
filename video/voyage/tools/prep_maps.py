"""Builds the per-scene RGBA "map" textures used by the WebGL renderer.
R = depth (near = 1), G = subject mask, B = water / exterior mask, A = sway mask.
Inputs (assets/): img{i}.png, depth{i}_raw.png (Depth Anything V2), mask{i}.png (rembg)."""
import numpy as np
from PIL import Image
from scipy import ndimage as nd

def load(p): return np.asarray(Image.open(p).convert('L'), np.float32) / 255
def hsv(i):
    a = np.asarray(Image.open(f'assets/img{i}.png').convert('HSV'), np.float32) / 255
    return a[..., 0] * 360, a[..., 1], a[..., 2]

for i in (1, 2, 3):
    d = load(f'assets/depth{i}_raw.png')
    m = load(f'assets/mask{i}.png')
    H, W = d.shape
    yy, xx = np.mgrid[0:H, 0:W] / np.array([H, W])[:, None, None]
    h, s, v = hsv(i)

    # Character keeps a gentle relief but moves almost as a rigid card -> no face warping.
    core = m > 0.5
    med = np.median(d[core])
    flat = med + 0.3 * (d - med)
    d = d * (1 - m) + flat * m
    # Grow foreground edges a little so silhouettes carry their own pixels, then soften.
    d = nd.grey_dilation(d, size=(7, 7))
    d = nd.gaussian_filter(d, 2.0)

    water = np.zeros_like(d); sway = np.zeros_like(d)
    if i == 1:
        water = ((h > 150) & (h < 205) & (s > 0.35) & (v > 0.35) & (yy > 0.5)).astype(np.float32)
        palms = ((h > 50) & (h < 140) & (s > 0.3) & (xx > 0.72) & (yy < 0.5)).astype(np.float32) * np.clip((xx - 0.72) * 6, 0, 1)
        ribbons = ((xx < 0.17) & (yy > 0.53) & (yy < 0.85)).astype(np.float32) * np.clip((yy - 0.53) * 4, 0, 1)
        sway = np.maximum(nd.gaussian_filter(palms, 6), nd.gaussian_filter(ribbons, 4) * 1.0)
    if i == 2:
        water = ((h > 150) & (h < 210) & (s > 0.25) & (v > 0.3) & (yy > 0.36)).astype(np.float32)
    if i == 3:
        # Exterior seen through the window: far depth inside the window's bounding area.
        water = ((d < 0.18) & (xx > 0.66) & (yy > 0.1) & (yy < 0.58)).astype(np.float32)
        water = nd.binary_opening(water > 0, iterations=3).astype(np.float32)
    water = np.clip(nd.gaussian_filter(water * (1 - m), 2.5), 0, 1)

    rgba = np.stack([d, m, water, sway], -1)
    Image.fromarray((np.clip(rgba, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA').save(f'assets/map{i}.png')
    print(i, 'subject depth', round(float(med), 3))
