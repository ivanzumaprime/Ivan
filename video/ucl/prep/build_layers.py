# Build layered 2.5D assets for one scene:
#   background plate (outpainted + objects removed with LaMa, own depth from Depth Anything),
#   object layers (soft alpha from guided filter on the 2x image, occluded parts behind nearer
#   layers reconstructed with LaMa, disparity extended by nearest-fill + smoothing).
# Usage: python build_layers.py <scene numbers...>
import sys, os, json, glob, numpy as np, torch, cv2, spandrel
from PIL import Image
from scipy import ndimage as ndi
from safetensors.torch import load_file
sys.path.insert(0, os.path.dirname(__file__))
from spec import SPEC, LAYERS, CFG

torch.set_num_threads(4)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORK = os.environ.get("WORK", "/tmp/claude-0/work")
OUT = os.path.join(ROOT, "assets")

_lama = None
DEPTH_ONLY = bool(os.environ.get("DEPTH_ONLY"))
def lama(img, hole):
    """img float32 HxWx3 [0,1], hole bool HxW -> inpainted float32 HxWx3"""
    global _lama
    if _lama is None:
        from huggingface_hub import hf_hub_download
        _lama = spandrel.ModelLoader().load_from_state_dict(load_file(hf_hub_download("michaelgold/big-lama", "big-lama.safetensors"))).eval()
    H, W, _ = img.shape
    ph, pw = (-H) % 8, (-W) % 8
    x = np.pad(img, ((0, ph), (0, pw), (0, 0)), mode="reflect")
    m = np.pad(hole, ((0, ph), (0, pw)), mode="edge").astype(np.float32)
    with torch.no_grad():
        o = _lama(torch.from_numpy(x).permute(2, 0, 1)[None], torch.from_numpy(m)[None, None])
    o = o[0].permute(1, 2, 0).numpy()[:H, :W]
    return np.where(hole[..., None], np.clip(o, 0, 1), img)

def lama_crop(img, hole, margin=96, extra=None):
    """inpaint `hole`; `extra` pixels are also hidden from LaMa (e.g. nearer objects, so their texture
    does not leak into the reconstruction) but only the crop around `hole` is processed."""
    ys, xs = np.nonzero(hole)
    if len(ys) == 0:
        return img
    H, W = hole.shape
    y0, y1 = max(0, ys.min() - margin), min(H, ys.max() + margin + 1)
    x0, x1 = max(0, xs.min() - margin), min(W, xs.max() + margin + 1)
    h = hole[y0:y1, x0:x1]
    if extra is not None:
        h = h | extra[y0:y1, x0:x1]
    out = img.copy()
    out[y0:y1, x0:x1] = lama(img[y0:y1, x0:x1], h)
    return out

def nearest_fill(a, known):
    if known.all():
        return a
    idx = ndi.distance_transform_edt(~known, return_distances=False, return_indices=True)
    return a[tuple(idx)]

def smooth_fill(a, known, sigma):
    f = nearest_fill(a, known)
    return ndi.gaussian_filter(f, sigma) if sigma > 0 else f

def disk(r):
    y, x = np.ogrid[-r:r + 1, -r:r + 1]
    return x * x + y * y <= r * r

def dilate(m, r):
    return ndi.binary_dilation(m, disk(r)) if r > 0 else m

def erode(m, r):
    return ndi.binary_erosion(m, disk(r)) if r > 0 else m

def soft_alpha(mask1x, up2x, radius=6, eps=2e-3):
    m2 = cv2.resize(mask1x.astype(np.float32), (up2x.shape[1], up2x.shape[0]), interpolation=cv2.INTER_LINEAR)
    g = cv2.cvtColor(up2x, cv2.COLOR_RGB2GRAY).astype(np.float32) / 255
    a = cv2.ximgproc.guidedFilter(g, m2, radius, eps)
    a = np.clip((a - 0.5) * 1.15 + 0.5, 0, 1)
    # never extend far outside the original silhouette, never punch holes deep inside it
    near = cv2.dilate((m2 > 0.5).astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    core = cv2.erode((m2 > 0.5).astype(np.uint8), np.ones((7, 7), np.uint8)) > 0
    a = np.where(near, a, 0)
    a = np.where(core, 1, a)
    return a

def da_disp(img_u8):
    from depth import infer  # lazy: loads Depth Anything
    return infer(Image.fromarray(img_u8), long_side=770)

def pushpull(val, known):
    """smooth fill of unknown values from known ones (multi-scale averaging, then upsampling)."""
    v = np.where(known, val, 0).astype(np.float64); w = known.astype(np.float64)
    pyr = [(v, w)]
    while min(v.shape) > 4:
        v = np.pad(v, ((0, v.shape[0] % 2), (0, v.shape[1] % 2))); w = np.pad(w, ((0, w.shape[0] % 2), (0, w.shape[1] % 2)))
        h2, w2 = v.shape
        v = v.reshape(h2 // 2, 2, w2 // 2, 2).sum((1, 3)); w = w.reshape(h2 // 2, 2, w2 // 2, 2).sum((1, 3))
        pyr.append((v, w))
    cur = pyr[-1][0] / np.maximum(pyr[-1][1], 1e-9)
    for v, w in reversed(pyr[:-1]):
        upv = cv2.resize(cur.astype(np.float32), (cur.shape[1] * 2, cur.shape[0] * 2), interpolation=cv2.INTER_LINEAR).astype(np.float64)
        upv = cv2.GaussianBlur(upv, (0, 0), 0.8)[:v.shape[0], :v.shape[1]]
        a = np.clip(w, 0, 1)
        cur = np.where(w > 0, v / np.maximum(w, 1e-9), upv) * a + upv * (1 - a)
    return cur.astype(np.float32)

def robust_affine(src, dst):
    a, b = np.polyfit(src, dst, 1)
    for _ in range(3):
        r = np.abs(a * src + b - dst)
        keep = r < np.percentile(r, 80)
        a, b = np.polyfit(src[keep], dst[keep], 1)
    return a, b

def save_rgba(path, rgb2x, a2x):
    rgba = np.dstack([rgb2x, (np.clip(a2x, 0, 1) * 255 + 0.5).astype(np.uint8)])
    Image.fromarray(rgba, "RGBA").save(path, compress_level=4)

def build_bg(i, cfg, src, srcf, acc, objs, up, dn, od, P, meta, H, W):
    hole = dilate(acc, cfg.get("bg_dilate", 11))
    if "bg_extra_hole" in cfg:
        hole |= dilate(cfg["bg_extra_hole"](src, objs), 2)
    padded = np.pad(srcf, ((P, P), (P, P), (0, 0)), mode="reflect")
    hole_p = np.pad(hole, ((P, P), (P, P)), constant_values=True)
    if cfg.get("bg_fill") == "pushpull":
        # almost everything removed (e.g. tunnel around a bright opening): soft extension of what is visible
        plate = np.dstack([pushpull(padded[..., c], ~hole_p) for c in range(3)])
        plate = np.where(hole_p[..., None], plate, padded)
    else:
        plate = lama(padded, hole_p)
    # second pass at half resolution for large-scale coherence of big holes, used deep inside holes
    if hole.mean() > 0.25 and cfg.get("bg_fill") != "pushpull":
        sm = cv2.resize(padded, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA)
        smh = cv2.resize(hole_p.astype(np.uint8), (sm.shape[1], sm.shape[0]), interpolation=cv2.INTER_NEAREST) > 0
        coarse = cv2.resize(lama(sm, smh), (padded.shape[1], padded.shape[0]), interpolation=cv2.INTER_CUBIC)
        dist = ndi.distance_transform_edt(hole_p)
        w = np.clip((dist - 40) / 60, 0, 1)[..., None]
        plate = np.where(hole_p[..., None], plate * (1 - w) + coarse * w, plate)
    plate_u8 = (np.clip(plate, 0, 1) * 255 + 0.5).astype(np.uint8)
    Ph, Pw = plate.shape[:2]
    plate2 = cv2.resize(plate_u8, (Pw * 2, Ph * 2), interpolation=cv2.INTER_CUBIC)
    known2 = cv2.resize((~hole_p).astype(np.float32), (Pw * 2, Ph * 2), interpolation=cv2.INTER_LINEAR)
    known2 = cv2.GaussianBlur(np.clip(known2 * 2 - 1, 0, 1), (0, 0), 1.5)[..., None]
    up_p = plate2.copy()
    up_p[2 * P:2 * P + 2 * H, 2 * P:2 * P + 2 * W] = up
    bg2 = (up_p * known2 + plate2 * (1 - known2) + 0.5).astype(np.uint8)
    Image.fromarray(bg2).save(f"{od}/bg.png", compress_level=4)
    # background disparity: the scene's own disparity where the background is visible, smooth membrane fill
    # (push-pull) behind the removed objects and in the outpainted margins -> no ghost silhouettes in depth
    k = np.pad(erode(~hole, 4), ((P, P), (P, P)), constant_values=False)
    dn_p = np.pad(dn, ((P, P), (P, P)), mode="edge")
    bgd = pushpull(dn_p, k)
    bgd = np.where(k, ndi.gaussian_filter(dn_p, 1.0), bgd)
    bgd = ndi.gaussian_filter(bgd, 2.0)
    if cfg.get("bg_flat") is not None:
        bgd = np.full_like(bgd, float(np.median(bgd[k])) if cfg["bg_flat"] == "median" else cfg["bg_flat"])
    bgd = bgd.astype(np.float32)
    bgd.tofile(f"{od}/bg_d.bin")
    Image.fromarray((np.clip(bgd, 0, 1) * 255).astype(np.uint8)).save(f"{WORK}/depth/s{i:02d}_bg_viz.png")
    meta["layers"].append({"name": "bg", "img": "bg.png", "disp": "bg_d.bin", "rect": [-P, -P, W + P, H + P],
                           "dw": Pw, "dh": Ph, "median": float(np.median(bgd[k]))})
    print(i, "bg done", flush=True)

def build(i):
    cfg = CFG.get(i, {})
    src = np.asarray(Image.open(f"{ROOT}/source/{i:02d}.png").convert("RGB"))
    H, W, _ = src.shape
    import time
    while not os.path.exists(f"{WORK}/up2x/{i:02d}.png"):
        time.sleep(10)
    time.sleep(2)
    up = np.asarray(Image.open(f"{WORK}/up2x/{i:02d}.png").convert("RGB"))
    if up.shape[:2] != (2 * H, 2 * W):
        up = cv2.resize(up, (2 * W, 2 * H), interpolation=cv2.INTER_LANCZOS4)
    d = np.load(f"{WORK}/depth/{i:02d}.npy")
    lo, hi = np.percentile(d, 0.5), np.percentile(d, 99.5)
    dn = (d - lo) / (hi - lo)
    objs = {n: np.asarray(Image.open(f"{WORK}/masks/{i:02d}_{n}.png")) > 127 for n, _ in SPEC[i]}
    objs.update({n: f(objs, H, W) for n, f in cfg.get("extra_masks", {}).items()})
    layers = []
    for n, expr, opt in LAYERS(i):
        m = eval(expr, {"np": np}, dict(objs)) if expr != n else objs[n]
        layers.append((n, m.astype(bool), opt))
    # exclusive masks: nearer layers own shared pixels
    excl, front = [], []
    acc = np.zeros((H, W), bool)
    for n, m, opt in reversed(layers):
        excl.insert(0, m & ~acc)
        front.insert(0, acc.copy())
        acc |= m
    od = f"{OUT}/s{i:02d}"
    os.makedirs(od, exist_ok=True)
    meta = {"W": W, "H": H, "dnRange": [float(lo), float(hi)], "layers": []}
    srcf = src.astype(np.float32) / 255

    # ---------------- background plate ----------------
    P = cfg.get("pad", 176)
    old_meta = f"{od}/meta.json"
    if os.environ.get("SKIP_BG") and os.path.exists(old_meta):
        bgm = json.load(open(old_meta))["layers"][0]
        assert bgm["name"] == "bg" and bgm["rect"][0] == -P
        meta["layers"].append(bgm)
        print(i, "bg reused", flush=True)
    else:
        build_bg(i, cfg, src, srcf, acc, objs, up, dn, od, P, meta, H, W)


    # ---------------- object layers ----------------
    cur = srcf
    for li, (n, m, opt) in enumerate(layers):
        ex = excl[li]
        if ex.sum() < 50:
            continue
        srcf_l, up_l = srcf, up
        if "copy_dy" in opt:
            # identical repeated element (score panels): rebuild the part hidden by nearer layers
            # with the exact pixels of the same element `copy_dy` rows below
            dy = opt["copy_dy"]
            hidden = (m & ~ex) | (m & dilate(front[li], 4))
            yy, xx = np.nonzero(hidden)
            srcf_l = srcf.copy(); srcf_l[yy, xx] = srcf[np.clip(yy + dy, 0, H - 1), xx]
            h2 = cv2.resize(hidden.astype(np.uint8), (2 * W, 2 * H), interpolation=cv2.INTER_NEAREST) > 0
            Y2, X2 = np.nonzero(h2)
            up_l = up.copy(); up_l[Y2, X2] = up[np.clip(Y2 + 2 * dy, 0, 2 * H - 1), X2]
            ex = m.copy()
        r = opt.get("ext", 28)
        ext = dilate(ex, r) & front[li] & ~ex
        if opt.get("no_inpaint"):
            ext[:] = False   # never carry a nearer object's raw pixels in an un-inpainted layer
        # strip of this layer's own pixels touching a nearer object: often carries the nearer object's
        # anti-aliased fringe (hair...) -> re-synthesise it together with the hidden part
        contam = ex & dilate(front[li], opt.get("contam", 13))
        if "copy_dy" in opt:
            contam[:] = False
        col = srcf_l
        if DEPTH_ONLY and opt.get("pad"):
            continue
        if DEPTH_ONLY:
            pass
        elif (ext.any() or contam.any()) and not opt.get("no_inpaint"):
            col = lama_crop(srcf_l, ext | contam, extra=dilate(front[li], 2))
        region = ex | ext
        ys, xs = np.nonzero(dilate(region, 8))
        x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
        if not DEPTH_ONLY:
            # alpha (2x)
            a2 = soft_alpha(ex, up_l, radius=opt.get("guide_r", 6))
            # hidden-part extension fades out with distance from the visible silhouette (no hard ghost edge)
            dext = ndi.distance_transform_edt(~ex)
            fade = np.clip(1.0 - (dext - 2.0) / max(r - 2.0, 1.0), 0, 1) ** 1.5
            e2 = cv2.resize((ext * fade).astype(np.float32), (2 * W, 2 * H), interpolation=cv2.INTER_LINEAR)
            a2 = np.maximum(a2, e2)
            c2 = cv2.resize((col * 255 + 0.5).astype(np.uint8), (2 * W, 2 * H), interpolation=cv2.INTER_CUBIC)
            exw = cv2.GaussianBlur(cv2.resize((ex & ~contam).astype(np.float32), (2 * W, 2 * H)), (0, 0), 1.0)[..., None]
            c2 = (up_l * exw + c2 * (1 - exw) + 0.5).astype(np.uint8)
            # colour decontamination at the soft edge: pull edge colours towards the interior colours
            inner = erode(ex, 2)
            if inner.sum() > 100:
                inner2 = cv2.resize(inner.astype(np.uint8), (2 * W, 2 * H), interpolation=cv2.INTER_NEAREST) > 0
                ys0, xs0 = np.nonzero(dilate(region, 10))
                by0, by1, bx0, bx1 = 2 * ys0.min(), 2 * ys0.max() + 2, 2 * xs0.min(), 2 * xs0.max() + 2
                idx = ndi.distance_transform_edt(~inner2[by0:by1, bx0:bx1], return_distances=False, return_indices=True)
                fillc = c2.astype(np.float32).copy()
                fillc[by0:by1, bx0:bx1] = c2[by0:by1, bx0:bx1][idx[0], idx[1]]
                edge = np.clip(1 - a2, 0, 1)[..., None] * (a2[..., None] > 0.02)
                c2 = (c2 * (1 - 0.6 * edge) + fillc * 0.6 * edge + 0.5).astype(np.uint8)
            if opt.get("pad"):
                # environment layer (tunnel walls/floor): extend it beyond the frame like the background plate
                Pp = P
                srcp = np.pad(col, ((Pp, Pp), (Pp, Pp), (0, 0)), mode="reflect")
                holep = np.pad(np.zeros((H, W), bool), ((Pp, Pp), (Pp, Pp)), constant_values=True)
                colp = lama(srcp, holep)
                c2p = cv2.resize((colp * 255 + 0.5).astype(np.uint8), (2 * (W + 2 * Pp), 2 * (H + 2 * Pp)), interpolation=cv2.INTER_CUBIC)
                c2p[2 * Pp:2 * Pp + 2 * H, 2 * Pp:2 * Pp + 2 * W] = c2
                a2p = np.pad(a2, ((2 * Pp, 2 * Pp), (2 * Pp, 2 * Pp)), constant_values=1.0)
                # only keep the margin where the layer touches the frame border
                touch = np.pad(region, ((Pp, Pp), (Pp, Pp)), mode="edge")
                touch2 = cv2.resize(touch.astype(np.float32), (a2p.shape[1], a2p.shape[0]), interpolation=cv2.INTER_LINEAR)
                inner = np.zeros_like(a2p, bool); inner[2 * Pp:2 * Pp + 2 * H, 2 * Pp:2 * Pp + 2 * W] = True
                a2p = np.where(inner, a2p, a2p * touch2)
                save_rgba(f"{od}/{n}.png", c2p, a2p)
                kn = erode(ex, 3)
                dlp = pushpull(np.pad(dn, ((Pp, Pp), (Pp, Pp)), mode="edge"), np.pad(kn, ((Pp, Pp), (Pp, Pp))))
                dlp = np.where(np.pad(kn, ((Pp, Pp), (Pp, Pp))), np.pad(dn, ((Pp, Pp), (Pp, Pp)), mode="edge"), dlp)
                dlp = ndi.gaussian_filter(dlp, opt.get("depth_sigma", 2.0)).astype(np.float32)
                dlp.tofile(f"{od}/{n}_d.bin")
                meta["layers"].append({"name": n, "img": f"{n}.png", "disp": f"{n}_d.bin", "rect": [-Pp, -Pp, W + Pp, H + Pp],
                                       "dw": W + 2 * Pp, "dh": H + 2 * Pp, "median": float(np.median(dn[kn]))})
                print(i, n, "done (padded)", flush=True)
                continue
            save_rgba(f"{od}/{n}.png", c2[2 * y0:2 * y1, 2 * x0:2 * x1], a2[2 * y0:2 * y1, 2 * x0:2 * x1])
        # disparity: sample well inside the silhouette, extend outward, smooth
        er = opt.get("depth_erode", 9)
        kn = erode(ex, er)
        if kn.sum() < 30:
            kn = ex
        # ignore small isolated specks: their depth would leak into the extension around the silhouette
        from skimage.morphology import remove_small_objects
        kn2 = remove_small_objects(kn, max(150, int(0.02 * kn.sum())))
        if kn2.sum() > 30:
            kn = kn2
        mode = opt.get("relief", "full")
        if mode == "plane":
            yy, xx = np.nonzero(kn)
            A = np.c_[xx, yy, np.ones_like(xx)].astype(np.float64)
            coef, *_ = np.linalg.lstsq(A, dn[kn].astype(np.float64), rcond=None)
            Y, X = np.mgrid[0:H, 0:W]
            dl = (coef[0] * X + coef[1] * Y + coef[2]).astype(np.float32)
        elif mode == "flat":
            dl = np.full((H, W), np.median(dn[kn]), np.float32)
        else:
            dl = smooth_fill(dn, kn, opt.get("depth_sigma", 3.0)).astype(np.float32)
            # fuzzy edges (hair, fingers) often get background depth: clamp to the layer's interior range
            lo_, hi_ = np.percentile(dn[kn], 4), np.percentile(dn[kn], 99)
            dl = np.clip(dl, lo_, hi_)
        if "disp_override" in opt:
            dl = np.full((H, W), opt["disp_override"], np.float32)
        crop = np.ascontiguousarray(dl[y0:y1, x0:x1]).astype(np.float32)
        crop.tofile(f"{od}/{n}_d.bin")
        meta["layers"].append({"name": n, "img": f"{n}.png", "disp": f"{n}_d.bin", "rect": [int(x0), int(y0), int(x1), int(y1)],
                               "dw": int(x1 - x0), "dh": int(y1 - y0), "median": float(np.median(dn[kn])),
                               "centroid": [float(np.mean(np.nonzero(ex)[1])), float(np.mean(np.nonzero(ex)[0]))]})
        print(i, n, "done", [int(x0), int(y0), int(x1), int(y1)], flush=True)
    # ---------------- keyed custom layers (soft alpha straight from the image) ----------------
    for n, fn, after, opt in cfg.get("custom_layers", []):
        a1 = fn(src, objs).astype(np.float32)
        ys, xs = np.nonzero(a1 > 0.01)
        x0, x1, y0, y1 = max(0, xs.min() - 6), min(W, xs.max() + 7), max(0, ys.min() - 6), min(H, ys.max() + 7)
        a2 = cv2.resize(a1, (2 * W, 2 * H), interpolation=cv2.INTER_LINEAR)
        save_rgba(f"{od}/{n}.png", up[2 * y0:2 * y1, 2 * x0:2 * x1], a2[2 * y0:2 * y1, 2 * x0:2 * x1])
        ref = opt["relief"].split(":")[1]
        kn = erode(objs[ref], 3)
        yy, xx = np.nonzero(kn)
        A = np.c_[xx, yy, np.ones_like(xx)].astype(np.float64)
        coef, *_ = np.linalg.lstsq(A, dn[kn].astype(np.float64), rcond=None)
        Y, X = np.mgrid[y0:y1, x0:x1]
        dl = (coef[0] * X + coef[1] * Y + coef[2]).astype(np.float32) + opt.get("offset", 0)
        dl.tofile(f"{od}/{n}_d.bin")
        entry = {"name": n, "img": f"{n}.png", "disp": f"{n}_d.bin", "rect": [int(x0), int(y0), int(x1), int(y1)],
                 "dw": int(x1 - x0), "dh": int(y1 - y0), "median": float(np.median(dl))}
        idx = next(k for k, l in enumerate(meta["layers"]) if l["name"] == after)
        meta["layers"].insert(idx + 1, entry)
        print(i, n, "custom done", flush=True)
    if DEPTH_ONLY:
        old = json.load(open(f"{od}/meta.json"))
        for L in meta["layers"]:
            o = next((l for l in old["layers"] if l["name"] == L["name"]), None)
            assert o is None or o["rect"] == L["rect"], (L["name"], o and o["rect"], L["rect"])
        return
    json.dump(meta, open(f"{od}/meta.json", "w"), indent=1)

if __name__ == "__main__":
    for a in sys.argv[1:]:
        build(int(a))
