# Builds 3D layers from image + depth:
#   NN.jpg      original colour (foreground layer colour)
#   NN_bg.jpg   background with foreground removed & inpainted (revealed by parallax)
#   NN_dep.png  R,G = 16-bit foreground depth, B = 8-bit background depth (1 = near)
#   NN_m.png    foreground alpha (silhouette, with depth-discontinuity seams cut out)
#   NN_m2.png   (scene 13 only) scoreboard row cards
import sys, numpy as np, cv2
src, dep, out = sys.argv[1:4]
# per-scene foreground threshold override (None = Otsu)
THR = {1: .55, 2: .3, 3: .5, 4: .24, 5: .55, 6: .5, 7: .25, 8: .3, 9: .45, 10: .45, 11: .27, 12: .3, 13: .55, 14: .45}
GAM = {2: .6, 4: .5, 5: .7, 8: .6, 11: .5, 12: .6}
ROWS = [.129, .218, .307, .395, .483, .573, .663]

def fill(img, mask, r=6):
    # inpaint at half-res (Telea) then upsample; keep original outside mask
    h, w = mask.shape
    sm = cv2.resize(img, (w // 2, h // 2), interpolation=cv2.INTER_AREA)
    mm = cv2.resize(mask, (w // 2, h // 2), interpolation=cv2.INTER_NEAREST)
    f = cv2.inpaint(sm, mm, r, cv2.INPAINT_TELEA)
    f = cv2.resize(f, (w, h), interpolation=cv2.INTER_CUBIC)
    m3 = (mask > 0)[..., None] if img.ndim == 3 else (mask > 0)
    return np.where(m3, f, img)

def far_fill(img, hole, d, smooth):
    m = hole > 0; out = img.astype(np.float32).copy(); Wd = img.shape[1]
    for y in range(img.shape[0]):
        row = m[y]
        if not row.any(): continue
        idx = np.flatnonzero(np.diff(np.concatenate([[0], row.astype(np.int8), [0]])))
        for a, b in zip(idx[0::2], idx[1::2]):
            n = b - a
            dl = d[y, a - 1] if a > 0 else 9.; dr = d[y, b] if b < Wd else 9.
            if dl <= dr and a > 0:      # left side is farther: mirror it rightwards
                src = [a - 1 - (k % a) for k in range(n)]
            elif b < Wd:
                src = [b + ((n - 1 - k) % (Wd - b)) for k in range(n)]
            else: continue
            out[y, a:b] = img[y, src]
    lo_t = cv2.GaussianBlur(out, (0, 0), 5); lo_s = cv2.GaussianBlur(smooth.astype(np.float32), (0, 0), 5)
    res = np.where(m[..., None], np.clip(out * .7 + (lo_s + out - lo_t) * .3, 0, 255), img)
    return res.astype(np.uint8)

def mirror_fill(img, hole, smooth):
    # textured hole filling: mirror real texture across the hole border (horizontally and
    # vertically), blend both, then match the low frequencies of the Telea fill
    H, W = hole.shape
    def runs_fill(src, msk):
        out = src.copy()
        for y in range(src.shape[0]):
            row = msk[y]
            if not row.any(): continue
            idx = np.flatnonzero(np.diff(np.concatenate([[0], row.astype(np.int8), [0]])))
            for a, b in zip(idx[0::2], idx[1::2]):
                n = b - a
                for k in range(n):
                    left = a - 1 - (k % max(1, a)) if a > 0 else None
                    right = b + ((n - 1 - k) % max(1, src.shape[1] - b)) if b < src.shape[1] else None
                    if left is None and right is None: break
                    use_left = left is not None and (k < n / 2 or right is None)
                    out[y, a + k] = src[y, left] if use_left else src[y, right]
        return out
    m = hole > 0
    tex = runs_fill(img, m).astype(np.float32)
    lo_t = cv2.GaussianBlur(tex, (0, 0), 6); lo_s = cv2.GaussianBlur(smooth.astype(np.float32), (0, 0), 6)
    dist = cv2.distanceTransform(m.astype(np.uint8), cv2.DIST_L2, 5)
    w = np.clip(1 - dist / 45., 0, 1)[..., None]
    res = np.clip(lo_s + (tex - lo_t) * w, 0, 255)
    res = np.where(m[..., None], res, img)
    return res.astype(np.uint8)

for i in range(1, 15):
    im = cv2.imread(f'{src}/{i:02d}.jpg')
    d = np.load(f'{dep}/{i:02d}_depth.npy')
    H, W = d.shape
    d = np.power(d, GAM.get(i, 1.0))
    d = cv2.bilateralFilter(d.astype(np.float32), 9, .08, 6)
    fg = (d > THR[i]).astype(np.uint8)
    rowmask = np.zeros_like(fg)
    if i == 13:
        for ry in ROWS:
            x0, x1, y0, y1 = int(.512 * W), int(.988 * W), int((ry - .044) * H), int((ry + .044) * H)
            r = (y1 - y0) // 2
            cv2.rectangle(rowmask, (x0 + r, y0), (x1 - r, y1), 1, -1)
            cv2.circle(rowmask, (x0 + r, (y0 + y1) // 2), r, 1, -1); cv2.circle(rowmask, (x1 - r, (y0 + y1) // 2), r, 1, -1)
        fg[rowmask > 0] = 0
    fg = cv2.morphologyEx(fg, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    # keep only sizeable components
    n, lab, st, _ = cv2.connectedComponentsWithStats(fg)
    keep = np.zeros_like(fg)
    for k in range(1, n):
        if st[k, cv2.CC_STAT_AREA] > 1500: keep[lab == k] = 1
    fg = keep
    # depth-discontinuity seams inside the foreground -> transparent
    gx = cv2.Sobel(d, cv2.CV_32F, 1, 0, ksize=3); gy = cv2.Sobel(d, cv2.CV_32F, 0, 1, ksize=3)
    g = np.sqrt(gx * gx + gy * gy)
    seam = (g > .09).astype(np.uint8)
    seam = cv2.dilate(seam, np.ones((3, 3), np.uint8))
    alpha = fg.astype(np.float32) * (1 - seam * .0)  # silhouettes
    alpha = alpha * (1 - seam.astype(np.float32))
    alpha = cv2.GaussianBlur(alpha, (5, 5), 1.2)
    # background: only the bands just in front of real depth steps are reconstructed
    # (that is all parallax can ever reveal); everything else keeps the original pixels
    dmin = cv2.erode(d, np.ones((61, 61), np.uint8))          # local far surface
    dmin = cv2.erode(dmin, np.ones((31, 31), np.uint8))
    near = ((d - dmin) > .045).astype(np.uint8)
    hole = cv2.dilate(((near * (fg > 0)) + rowmask > 0).astype(np.uint8), np.ones((9, 9), np.uint8))
    bg = mirror_fill(im, hole, fill(im, hole * 255, 7))
    dbg8 = np.where(hole > 0, cv2.GaussianBlur(dmin, (0, 0), 6), d).astype(np.float32)
    dbg8 = cv2.GaussianBlur(dbg8, (0, 0), 2.5)
    # foreground depth extended outward (push-pull) so silhouettes never stretch
    def pushpull(val, w):
        if min(val.shape) < 4 or w.min() > 0: return val
        sv = cv2.resize(val * w, (val.shape[1] // 2, val.shape[0] // 2), interpolation=cv2.INTER_AREA)
        sw = cv2.resize(w, (val.shape[1] // 2, val.shape[0] // 2), interpolation=cv2.INTER_AREA)
        coarse = pushpull(np.where(sw > 0, sv / np.maximum(sw, 1e-6), 0), (sw > 0).astype(np.float32))
        up = cv2.resize(coarse, (val.shape[1], val.shape[0]), interpolation=cv2.INTER_LINEAR)
        return np.where(w > 0, val, up)
    fgw = cv2.erode(((fg + rowmask) > 0).astype(np.uint8), np.ones((3, 3), np.uint8)).astype(np.float32)
    dext = pushpull(d.astype(np.float32), fgw)
    dext = np.where(fgw > 0, d, cv2.GaussianBlur(dext, (0, 0), 4))
    d8 = (np.clip(dext, 0, 1) * 65535).astype(np.uint16)
    dep_img = np.dstack([(dbg8 * 255).astype(np.uint8), (d8 & 255).astype(np.uint8), (d8 >> 8).astype(np.uint8)])  # BGR order => R=hi,G=lo,B=bg
    cv2.imwrite(f'{out}/{i:02d}.jpg', im, [cv2.IMWRITE_JPEG_QUALITY, 95])
    cv2.imwrite(f'{out}/{i:02d}_bg.jpg', bg, [cv2.IMWRITE_JPEG_QUALITY, 92])
    cv2.imwrite(f'{out}/{i:02d}_dep.png', dep_img)
    cv2.imwrite(f'{out}/{i:02d}_m.png', (alpha * 255).astype(np.uint8))
    if i == 13:
        cv2.imwrite(f'{out}/{i:02d}_m2.png', cv2.GaussianBlur(rowmask.astype(np.float32), (5, 5), 1.2).__mul__(255).astype(np.uint8))
    print(i, 'fg%', round(fg.mean() * 100, 1), flush=True)
