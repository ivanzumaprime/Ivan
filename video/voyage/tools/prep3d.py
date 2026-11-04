"""Layered 3D reconstruction of the three stills (run from video/voyage/).

For each image i it writes:
  assets/plate{i}.jpg  clean plate (x4): boy + near-object fringes removed and AI-inpainted (LaMa)
  assets/geo{i}.png    R = disparity of the full image (near = 1)
                       G = disparity of the clean plate (background extended under foreground)
                       B = tear mask (depth discontinuities -> the mesh is cut there)
                       A = boy alpha
  assets/fx{i}.png     R = water / window-exterior mask, G = sway mask (palms, ribbons),
                       B = boy relief disparity (rigid-ish character layer), A = sky / far mask
Inputs: assets/img{i}.png, assets/img{i}_x4.png, assets/depth{i}_raw.png, assets/mask{i}.png
"""
import numpy as np, onnxruntime as ort, cv2, sys
from PIL import Image
from scipy import ndimage as nd

lama = ort.InferenceSession('tools/models/lama.onnx', providers=['CPUExecutionProvider'])


def L(p): return np.asarray(Image.open(p).convert('L'), np.float32) / 255


def lama_fill(img, mask):
    """img HxWx3 float [0,1], mask HxW {0,1}. Runs LaMa on 512-wide overlapping square crops."""
    H, W, _ = img.shape
    s = 512 / W
    h = int(round(H * s / 8) * 8)
    im = cv2.resize(img, (512, h), interpolation=cv2.INTER_AREA)
    mk = (cv2.resize(mask, (512, h), interpolation=cv2.INTER_LINEAR) > 0.05).astype(np.float32)
    out = im.copy(); acc = np.zeros((h, 512, 1), np.float32); res = np.zeros_like(im)
    starts = list(range(0, max(1, h - 512), 300)) + [h - 512]
    for y in starts:
        ci = im[y:y + 512].transpose(2, 0, 1)[None].astype(np.float32)
        cm = mk[y:y + 512][None, None].astype(np.float32)
        o = lama.run(None, {'image': ci, 'mask': cm})[0][0].transpose(1, 2, 0)
        if o.max() > 2: o = o / 255.
        wy = np.minimum(np.arange(512) + 1, 512 - np.arange(512)).astype(np.float32)
        wy = np.clip(wy / 96., 0, 1)[:, None, None]
        if y == 0: wy[:256] = 1
        if y == h - 512: wy[256:] = 1
        res[y:y + 512] += o * wy; acc[y:y + 512] += wy
    res = res / np.maximum(acc, 1e-6)
    res = im * (1 - mk[..., None]) + res * mk[..., None]
    return cv2.resize(res, (W, H), interpolation=cv2.INTER_CUBIC)


for i in map(int, sys.argv[1:] or [1, 2, 3]):
    img = np.asarray(Image.open(f'assets/img{i}.png').convert('RGB'), np.float32) / 255
    H, W, _ = img.shape
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    yy /= H; xx /= W
    d = L(f'assets/depth{i}_raw.png')
    d = cv2.bilateralFilter(d, 9, 0.08, 5)          # crisp, de-noised disparity
    boy = L(f'assets/mask{i}.png')
    if i == 3:
        # keep only the boy (not the tray, pillow, camera) in the character layer
        tray = yy > (0.662 - 0.03 * xx)
        pillow = (xx > 0.74) & (yy > 0.57)
        boy = boy * (~tray) * (~pillow)
        boy = nd.gaussian_filter(boy, 0.8)
    boy = np.clip(boy, 0, 1)

    # --- depth discontinuities -> tear mask (both sides of the jump)
    jump = (nd.grey_dilation(d, size=5) - nd.grey_erosion(d, size=5)) > 0.07
    tear = nd.binary_dilation(jump, iterations=1)
    # the world layer never draws the boy's fringe: cut a halo around him (hero layer draws it with soft alpha)
    tear = (tear | nd.binary_dilation(boy > 0.015, iterations=5)).astype(np.float32)

    # --- clean-plate mask: boy + an 80 px fringe on the near side of every depth jump
    far_local = nd.grey_erosion(d, size=161)
    near_side = (d - far_local) > 0.06
    dist = nd.distance_transform_edt(~jump)
    M = (near_side & (dist < 80)) | (nd.binary_dilation(boy > 0.25, iterations=7))
    M = nd.binary_closing(M, iterations=3)
    M = nd.binary_dilation(M, iterations=2)
    Mf = M.astype(np.float32)

    # plate disparity: fill from the far side
    dp = d.copy(); dp[M] = 0
    d8 = (np.clip(d, 0, 1) * 255).astype(np.uint8)
    bgd = cv2.inpaint(d8, M.astype(np.uint8), 25, cv2.INPAINT_TELEA).astype(np.float32) / 255
    bgd = np.minimum(bgd, nd.grey_erosion(d, size=41))     # never nearer than the local background
    bgd = cv2.GaussianBlur(bgd, (0, 0), 6)
    dplate = np.where(M, bgd, d)
    dplate = cv2.GaussianBlur(dplate, (0, 0), 1.2)

    # plate colour with LaMa, composited over the x4 original
    fill = lama_fill(img, Mf)
    x4 = np.asarray(Image.open(f'assets/img{i}_x4.png').convert('RGB'), np.float32) / 255
    H4, W4, _ = x4.shape
    fill4 = cv2.resize(fill, (W4, H4), interpolation=cv2.INTER_CUBIC)
    m4 = cv2.resize(cv2.GaussianBlur(Mf, (0, 0), 1.5), (W4, H4), interpolation=cv2.INTER_LINEAR)[..., None]
    plate = x4 * (1 - m4) + fill4 * m4
    Image.fromarray((np.clip(plate, 0, 1) * 255 + .5).astype(np.uint8)).save(f'assets/plate{i}.jpg', quality=93)

    # character relief: rigid-ish (keeps proportions) but with real volume
    core = nd.binary_erosion(boy > 0.85, iterations=3)
    med = np.median(d[core])
    # smooth extrapolation of the character's depth (normalised convolution, no streaks)
    w = (core & (d > med - 0.15) & (d < med + 0.3)).astype(np.float32)
    num = cv2.GaussianBlur(d * w, (0, 0), 18); den = cv2.GaussianBlur(w, (0, 0), 18)
    ext = np.where(den > 1e-3, num / np.maximum(den, 1e-6), med)
    src = np.where(w > 0, d, ext)
    src = cv2.GaussianBlur(src, (0, 0), 3)
    relief = np.clip(med + 0.55 * (src - med), med - 0.1, med + 0.18)

    hh, ss, vv = [c.astype(np.float32) for c in cv2.split(cv2.cvtColor((img * 255).astype(np.uint8), cv2.COLOR_RGB2HSV))]
    hh *= 2; ss /= 255; vv /= 255
    water = np.zeros_like(d); sway = np.zeros_like(d); sky = np.zeros_like(d)
    if i == 1:
        water = ((hh > 150) & (hh < 205) & (ss > 0.35) & (vv > 0.35) & (yy > 0.5)).astype(np.float32)
        palms = ((hh > 50) & (hh < 140) & (ss > 0.3) & (xx > 0.72) & (yy < 0.5)).astype(np.float32) * np.clip((xx - 0.72) * 6, 0, 1)
        ribbons = ((xx < 0.17) & (yy > 0.53) & (yy < 0.85)).astype(np.float32) * np.clip((yy - 0.53) * 4, 0, 1)
        sway = np.maximum(nd.gaussian_filter(palms, 6), nd.gaussian_filter(ribbons, 4))
        sky = ((hh > 190) & (hh < 230) & (yy < 0.45) & (d < 0.12)).astype(np.float32)
    if i == 2:
        water = ((hh > 150) & (hh < 210) & (ss > 0.25) & (vv > 0.3) & (yy > 0.36)).astype(np.float32)
        water = nd.binary_closing(water > 0, iterations=4).astype(np.float32)
        sky = ((yy < 0.15) & (d < 0.1)).astype(np.float32)
    if i == 3:
        water = ((d < 0.18) & (xx > 0.66) & (yy > 0.1) & (yy < 0.58)).astype(np.float32)
        water = nd.binary_opening(water > 0, iterations=3).astype(np.float32)
        water = nd.binary_fill_holes(water > 0).astype(np.float32)
    if i == 3:   # the window view is shaded per pixel from the view direction: keep the mesh continuous there
        tear = tear * (1 - nd.binary_dilation(water > 0.5, iterations=10)) * 1.0
        tear = np.maximum(tear, nd.binary_dilation(boy > 0.015, iterations=5)).astype(np.float32)
    water = np.clip(nd.gaussian_filter(water * (1 - boy), 2.0), 0, 1)
    sky = np.clip(nd.gaussian_filter(sky, 3), 0, 1)

    geo = np.stack([d, dplate, tear, boy], -1)
    fx = np.stack([water, sway, relief, sky], -1)
    for name, arr in (('geo', geo), ('fx', fx)):
        Image.fromarray((np.clip(arr, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA').save(f'assets/{name}{i}.png')
    Image.fromarray((Mf * 255).astype(np.uint8)).save(f'assets/platemask{i}.png')
    print(i, 'boy disparity', round(float(med), 3), 'plate area', round(float(Mf.mean()), 3), flush=True)
