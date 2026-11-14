# Step 3: per-layer depth, normals, clean foreground colour, lights + crowd flash points -> assets.
import sys, json
import numpy as np, cv2
from scipy import ndimage as ndi
sys.argv += [None] * 3
S, SRC, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
W = S + '/work/'
sys.path.insert(0, W)

img = cv2.cvtColor(cv2.imread(SRC), cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
H, Wd = img.shape[:2]
matte = np.load(W + 'matte.npy')
plate = np.load(W + 'plate.npy')
hole = np.load(W + 'hole.npy')
d_src = np.load(W + 'depth_raw.npy')

# --- depth of the clean plate, aligned to the source depth on the pixels they share
import os
if not os.path.exists(W + 'depth_plate_raw.npy'):
    import onnxruntime as ort
    so = ort.SessionOptions(); so.intra_op_num_threads = 2
    s = ort.InferenceSession(S + '/models/depth_large.onnx', so, providers=['CPUExecutionProvider'])
    mean = np.array([0.485, 0.456, 0.406], np.float32); std = np.array([0.229, 0.224, 0.225], np.float32)
    x = cv2.resize(plate, (770, 1372), interpolation=cv2.INTER_CUBIC)
    x = ((x - mean) / std).transpose(2, 0, 1)[None].astype(np.float32)
    y = s.run(None, {s.get_inputs()[0].name: x})[0]
    y = y.reshape(y.shape[-2], y.shape[-1])
    np.save(W + 'depth_plate_raw.npy', cv2.resize(y, (Wd, H), interpolation=cv2.INTER_CUBIC))
d_pl = np.load(W + 'depth_plate_raw.npy')

known = ~cv2.dilate(hole.astype(np.uint8), np.ones((25, 25), np.uint8)).astype(bool)
A = np.stack([d_pl[known], np.ones(known.sum())], 1)
coef, *_ = np.linalg.lstsq(A, d_src[known], rcond=None)
d_bg = d_pl * coef[0] + coef[1]
res = np.abs(d_bg[known] - d_src[known])
print('plate depth fit', coef, 'resid mean', res.mean(), 'of range', d_src.max())
# The plate depth has the right structure but drifts from the source depth (relative-depth models are
# only affine-consistent). Correct it with a smooth residual field that matches the source exactly at
# the hole boundary (membrane interpolation), so ground contact points stay glued under camera moves.
resid = np.where(known, d_src - d_bg, 0).astype(np.float32)
sc = 4
r_s = cv2.resize(resid, (Wd // sc, H // sc), interpolation=cv2.INTER_AREA)
k_s = cv2.resize(known.astype(np.float32), (Wd // sc, H // sc), interpolation=cv2.INTER_AREA)
r_s = np.where(k_s > 0.999, r_s, 0).astype(np.float32)
r_f = cv2.inpaint(r_s, (k_s <= 0.999).astype(np.uint8), 9, cv2.INPAINT_TELEA)
r_f = cv2.GaussianBlur(r_f, (0, 0), 3.0)
r_f = cv2.resize(r_f, (Wd, H), interpolation=cv2.INTER_CUBIC)
d_fill = d_bg + r_f
soft = cv2.GaussianBlur((~known).astype(np.float32), (0, 0), 5.0)
soft = np.where(~known, 1.0, soft)
soft = cv2.GaussianBlur(soft, (0, 0), 3.0)
d_bg = d_src * (1 - soft) + d_fill * soft
d_bg = cv2.GaussianBlur(d_bg, (0, 0), 1.5)

DMAX = float(d_src.max())
d_bg = np.clip(d_bg / DMAX, 0, 1)

# --- foreground depth: inside the matte, extended outwards so the mesh never drops to the background
core = cv2.erode((matte > 0.7).astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool)
# drop background pockets that leak into the core (between hair spikes, fingers ...)
dn = d_src / d_src.max()
loc_max = ndi.grey_dilation(np.where(core, dn, 0), size=(45, 45))
core = core & (dn > 0.62 * loc_max)
idx = ndi.distance_transform_edt(~core, return_distances=False, return_indices=True)
d_fg = (d_src / DMAX)[idx[0], idx[1]]
d_fg = cv2.GaussianBlur(d_fg, (0, 0), 5.0)   # wide ramps at inner depth edges: surfaces slide instead of folding
d_fg = np.clip(d_fg, 0, 1)

# --- camera model shared with the renderer
FOVY, ZN, ZF = 50.0, 1.7, 30.0
f = 1.0 / np.tan(np.radians(FOVY) / 2)
asp = Wd / H
def to_z(d): return 1.0 / (d * (1 / ZN - 1 / ZF) + 1 / ZF)
z_fg = to_z(d_fg)
uu, vv = np.meshgrid((np.arange(Wd) + .5) / Wd, (np.arange(H) + .5) / H)
rx, ry = (2 * uu - 1) * asp / f, (1 - 2 * vv) / f
zc = z_fg[core]
print('fg z: min %.2f med %.2f max %.2f | bg z med %.2f' % (zc.min(), np.median(zc), zc.max(), np.median(to_z(d_bg))))

# --- normals: body shape from smoothed depth + fine detail from luminance (cloth folds, muscle)
zs = cv2.GaussianBlur(z_fg, (0, 0), 5.0)
P = np.stack([rx * zs, ry * zs, -zs], -1)
dPdx = np.gradient(P, axis=1); dPdy = -np.gradient(P, axis=0)
N = np.cross(dPdx, dPdy)
N /= np.linalg.norm(N, axis=-1, keepdims=True) + 1e-9
lum = img @ np.array([0.2126, 0.7152, 0.0722], np.float32)
hp = cv2.GaussianBlur(lum, (0, 0), 1.2) - cv2.GaussianBlur(lum, (0, 0), 9.0)
gx = cv2.Sobel(hp, cv2.CV_32F, 1, 0, ksize=3) / 8; gy = -cv2.Sobel(hp, cv2.CV_32F, 0, 1, ksize=3) / 8
K = 9.0
Nd = np.stack([N[..., 0] * 0.9 - gx * K, N[..., 1] * 0.9 - gy * K, np.maximum(N[..., 2], 0.25)], -1)
Nd /= np.linalg.norm(Nd, axis=-1, keepdims=True) + 1e-9
nrm_png = ((Nd * 0.5 + 0.5) * 255 + 0.5).astype(np.uint8)

# --- clean foreground colour: push solid colours outwards under the soft matte edge (no halo)
solid = cv2.erode((matte > 0.96).astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool)
idx2 = ndi.distance_transform_edt(~solid, return_distances=False, return_indices=True)
ext = img[idx2[0], idx2[1]]
ext = cv2.GaussianBlur(ext, (0, 0), 1.0)
wgt = np.clip((matte - 0.55) / 0.41, 0, 1)[..., None]
fg_col = img * wgt + ext * (1 - wgt)

# --- matte helpers: G = soft inner distance (rim light), B = wide blur (glow / contact shadow)
m8 = np.clip(matte, 0, 1)
inner = ndi.distance_transform_edt(m8 > 0.5).astype(np.float32)
rim = np.clip(inner / 26.0, 0, 1)
wide = cv2.GaussianBlur(m8, (0, 0), 38.0)
matte_png = (np.stack([wide, rim, m8], -1) * 255 + 0.5).astype(np.uint8)   # BGR order for cv2 -> R=m, G=rim, B=wide

# --- lights: bright floodlight clusters of the plate
pl = plate @ np.array([0.2126, 0.7152, 0.0722], np.float32)
br = (pl > 0.9) & (plate[..., 2] > 0.9)
br[int(H * 0.30):] = False
br = cv2.dilate(br.astype(np.uint8), np.ones((15, 15), np.uint8))
n, lab, stats, cent = cv2.connectedComponentsWithStats(br)
lights = []
for i in range(1, n):
    a = stats[i, cv2.CC_STAT_AREA]
    if a < 500: continue
    cx, cy = cent[i]
    lights.append(dict(u=float(cx / Wd), v=float(cy / H), r=float(np.sqrt(a / np.pi) / H), a=int(a),
                       d=float(d_bg[int(cy), int(cx)])))
lights.sort(key=lambda l: -l['a'])
print('lights', [(round(l['u'] * Wd), round(l['v'] * H), l['a']) for l in lights])

# --- crowd flash points: textured, non-grass, non-roof background
g = plate
grass = (g[..., 1] > g[..., 0] * 1.12) & (g[..., 1] > g[..., 2] * 1.12)
loc = cv2.GaussianBlur(pl * pl, (0, 0), 4) - cv2.GaussianBlur(pl, (0, 0), 4) ** 2
tex = np.sqrt(np.maximum(loc, 0))
crowd = (tex > 0.045) & ~grass & (pl > 0.10) & (pl < 0.85)
crowd[:int(H * 0.16)] = False; crowd[int(H * 0.645):] = False
crowd = cv2.morphologyEx(crowd.astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5), np.uint8)).astype(bool)
ys, xs = np.nonzero(crowd)
rng = np.random.default_rng(7)
sel = rng.choice(len(ys), 520, replace=False)
flashes = [[round(float((xs[i] + .5) / Wd), 4), round(float((ys[i] + .5) / H), 4), round(float(d_bg[ys[i], xs[i]]), 4)] for i in sel]
print('crowd frac', crowd.mean())

# --- reference points on the players (for camera targets), from the matte + depth
ys, xs = np.nonzero(core)
bbox = [float(xs.min() / Wd), float(ys.min() / H), float(xs.max() / Wd), float(ys.max() / H)]
print('fg bbox px', xs.min(), ys.min(), xs.max(), ys.max())

if OUT:
    os.makedirs(OUT, exist_ok=True)
    DW, DH = 470, 836
    for name, d in (('depth_fg', d_fg), ('depth_bg', d_bg)):
        q = cv2.resize(d, (DW, DH), interpolation=cv2.INTER_AREA)
        (q * 65535 + 0.5).astype('<u2').tofile(f'{OUT}/{name}.bin')
    cv2.imwrite(f'{OUT}/matte.png', matte_png)
    cv2.imwrite(f'{OUT}/normal.png', cv2.cvtColor(nrm_png, cv2.COLOR_RGB2BGR))
    np.save(W + 'fg_col.npy', fg_col.astype(np.float32))
    cv2.imwrite(W + 'fg_col.png', cv2.cvtColor((fg_col * 255 + 0.5).astype(np.uint8), cv2.COLOR_RGB2BGR))
    json.dump(dict(w=Wd, h=H, fovy=FOVY, zn=ZN, zf=ZF, depthW=DW, depthH=DH, lights=lights[:8], flashes=flashes,
                   bbox=bbox), open(f'{OUT}/meta.json', 'w'))
    # previews
    pv = np.hstack([cv2.applyColorMap((d_fg * 255).astype(np.uint8), cv2.COLORMAP_INFERNO),
                    cv2.applyColorMap((d_bg * 255).astype(np.uint8), cv2.COLORMAP_INFERNO),
                    cv2.cvtColor(nrm_png, cv2.COLOR_RGB2BGR)])
    cm = (plate * 255).astype(np.uint8)[..., ::-1].copy()
    cm[crowd] = (cm[crowd] * 0.5 + np.array([0, 0, 127])).astype(np.uint8)
    for l in lights[:8]: cv2.circle(cm, (int(l['u'] * Wd), int(l['v'] * H)), int(l['r'] * H), (0, 255, 255), 3)
    pv = np.hstack([pv, cm])
    cv2.imwrite(W + 'prev3.jpg', cv2.resize(pv, None, fx=0.42, fy=0.42, interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 88])
    # matte edge check: clean fg over flat magenta + over the plate shifted
    a = m8[..., None]
    chk = fg_col * a + np.array([1.0, 0.0, 1.0]) * (1 - a)
    cv2.imwrite(W + 'prev3b.jpg', cv2.cvtColor((chk[60:760, 120:940] * 255).astype(np.uint8), cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 90])
