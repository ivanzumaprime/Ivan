"""Compositor: depth-interleaved layer compositing + reflections + cinematic finishing for THE HUNTER AND THE HERO.

    comp = Compositor()
    rgb = comp.render_frame(f, states, secs, scale=1.0)      # uint8 (H*scale, W*scale, 3) RGB

Pipeline per frame (see CONTRACT.md):
  bg layers + character layers + fx layers  -> premultiplied-RGBA composite (numba kernels, float32 frame)
  planar wet-ground reflections (mirrored characters through the same camera, ripple-distorted, Fresnel weighted)
  ctx['distort'] shockwave remap, flashes, impact frames (fx.impact_frame)
  finishing: halation (bright emissive only) -> lateral chromatic aberration -> vignette -> grain -> fade
Character layers are NEVER blurred. Missing departments are replaced by small stubs (allow_stub) so the pipeline can be tested early.
"""
import importlib
import time
import numpy as np
import cv2
from numba import njit

from .config import W, H, N_FRAMES, MASTER_SEED, FPS, rng
from .state import Layer, FrameState
from . import rig

cv2.setNumThreads(1)


# ----------------------------------------------------------------------------------------------------------------------
# numba blit kernels (premultiplied uint8 RGBA onto float32 RGB, 0..255)
# ----------------------------------------------------------------------------------------------------------------------
@njit(cache=True, nogil=True)
def _over_k(dst, src, x0, y0):
    h, w = dst.shape[0], dst.shape[1]
    sh, sw = src.shape[0], src.shape[1]
    ys = max(0, -y0); ye = min(sh, h - y0)
    xs = max(0, -x0); xe = min(sw, w - x0)
    for yy in range(ys, ye):
        y = yy + y0
        for xx in range(xs, xe):
            x = xx + x0
            a = src[yy, xx, 3]
            if a == 255:
                dst[y, x, 0] = src[yy, xx, 0]; dst[y, x, 1] = src[yy, xx, 1]; dst[y, x, 2] = src[yy, xx, 2]
            else:
                inv = 1.0 - a * (1.0 / 255.0)
                for c in range(3):
                    v = dst[y, x, c] * inv + src[yy, xx, c]
                    dst[y, x, c] = v if v < 255.0 else 255.0


@njit(cache=True, nogil=True)
def _add_k(dst, src, x0, y0):
    h, w = dst.shape[0], dst.shape[1]
    sh, sw = src.shape[0], src.shape[1]
    ys = max(0, -y0); ye = min(sh, h - y0)
    xs = max(0, -x0); xe = min(sw, w - x0)
    for yy in range(ys, ye):
        y = yy + y0
        for xx in range(xs, xe):
            x = xx + x0
            for c in range(3):
                dst[y, x, c] += src[yy, xx, c]


@njit(cache=True, nogil=True)
def _alpha_max_k(dst, src, x0, y0):
    h, w = dst.shape[0], dst.shape[1]
    sh, sw = src.shape[0], src.shape[1]
    ys = max(0, -y0); ye = min(sh, h - y0)
    xs = max(0, -x0); xe = min(sw, w - x0)
    for yy in range(ys, ye):
        for xx in range(xs, xe):
            a = src[yy, xx, 3]
            if a > dst[yy + y0, xx + x0]:
                dst[yy + y0, xx + x0] = a


@njit(cache=True, nogil=True)
def _ripple_k(gx, gy, cxs, cys, rxs, rys, ages, amps, life):
    """Accumulate screen-space displacement (pixels) of expanding elliptical rain ripples into gx, gy (h,w)."""
    h, w = gx.shape
    n = cxs.shape[0]
    for i in range(n):
        cx = cxs[i]; cy = cys[i]; rx = rxs[i]; ry = rys[i]; age = ages[i]
        u_age = age / life
        rho0 = 0.12 + 0.88 * u_age                     # ring radius (normalised to full radius)
        wid = 0.20
        env = amps[i] * (1.0 - u_age) * (1.0 - u_age)
        ext = 1.0 + 3.0 * wid
        x_lo = max(0, int(cx - rx * ext)); x_hi = min(w, int(cx + rx * ext) + 2)
        y_lo = max(0, int(cy - ry * ext)); y_hi = min(h, int(cy + ry * ext) + 2)
        for y in range(y_lo, y_hi):
            v = (y - cy) / ry
            for x in range(x_lo, x_hi):
                u = (x - cx) / rx
                rho = np.sqrt(u * u + v * v)
                if rho < 1e-4:
                    continue
                d = (rho - rho0) / wid
                if d < -3.0 or d > 3.0:
                    continue
                prof = d * np.exp(-0.5 * d * d)        # derivative-of-gaussian ring slope
                k = env * prof / rho
                gx[y, x] += k * u
                gy[y, x] += k * v


# ----------------------------------------------------------------------------------------------------------------------
# small helpers
# ----------------------------------------------------------------------------------------------------------------------
def _imp(name):
    try:
        return importlib.import_module(name), None
    except Exception as e:      # ImportError, SyntaxError, half-written module ...
        return None, "%s: %s" % (type(e).__name__, e)


def _scale_layer(L, s):
    """Layer scaled by s (premultiplied-safe via INTER_AREA). Returns (rgba, x0, y0)."""
    if s == 1.0:
        return L.rgba, L.x0, L.y0
    a = L.rgba
    h, w = a.shape[:2]
    x0 = int(round(L.x0 * s)); y0 = int(round(L.y0 * s))
    nw = max(1, int(round(w * s))); nh = max(1, int(round(h * s)))
    return cv2.resize(a, (nw, nh), interpolation=cv2.INTER_AREA), x0, y0


def _smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def impact_active(s):
    im = s.impact
    if not im:
        return False
    t0 = im.get("t0"); dur = im.get("dur")
    if t0 is None or dur is None:
        return True
    return t0 <= s.f < t0 + dur


class _Timer:
    def __init__(self, store):
        self.store = store; self.t = time.perf_counter()

    def lap(self, name):
        n = time.perf_counter(); self.store[name] = self.store.get(name, 0.0) + (n - self.t); self.t = n


# ----------------------------------------------------------------------------------------------------------------------
# Stubs (used only when a department's module is missing and allow_stub=True)
# ----------------------------------------------------------------------------------------------------------------------
class StubBackground:
    """Sky gradient + perspective wet ground + lamp glows. ground_mask(state) -> float32 (H,W)."""
    def __init__(self, seed=0):
        self._sky = None; self._gkey = None; self._g = None

    def _ground(self, cam):
        key = (tuple(np.round(cam.eye, 3)), tuple(np.round(cam.target, 3)), cam.focal_mm, cam.roll_deg)
        if key != self._gkey:
            ys, xs = np.mgrid[0:H, 0:W].astype(np.float32)
            rz = cam.ray(xs + .5, ys + .5)[..., 2]
            below = rz < -2e-3
            t = np.where(below, -cam.eye[2] / np.where(below, rz, -1), 0)
            ray = cam.ray(xs + .5, ys + .5)
            wx = cam.eye[0] + ray[..., 0] * t; wy = cam.eye[1] + ray[..., 1] * t
            tile = ((np.floor(wx / 1.5) + np.floor(wy / 1.5)) % 2).astype(np.float32)
            fog = 1 - np.exp(-0.018 * np.maximum(t, 0))
            base = np.stack([20 + 8 * tile, 24 + 8 * tile, 34 + 8 * tile], -1)
            sky = np.array([30, 40, 62], np.float32)
            col = base * (1 - fog[..., None]) + sky * fog[..., None]
            a = below.astype(np.uint8) * 255
            rgba = np.dstack([col.astype(np.uint8), a])
            rgba[..., :3] = (rgba[..., :3].astype(np.uint16) * a[..., None] // 255).astype(np.uint8)
            self._g = (rgba, below.astype(np.float32) * 0.8)
            self._gkey = key
        return self._g

    def render(self, s):
        if self._sky is None:
            yy = np.linspace(0, 1, H, dtype=np.float32)[:, None, None]
            top = np.array([10, 14, 26], np.float32); bot = np.array([56, 74, 112], np.float32)
            sky = top + (bot - top) * yy ** 0.8
            sky = np.broadcast_to(sky, (H, W, 3)).astype(np.uint8)
            self._sky = np.dstack([sky, np.full((H, W), 255, np.uint8)])
        layers = [Layer(1e6, self._sky, 0, 0, "sky")]
        g, _ = self._ground(s.cam)
        layers.append(Layer(5e4, g, 0, 0, "ground"))
        # a lamp glow
        px, z = s.cam.project(np.array([[9.9, 21.0, 6.4]]))
        if np.isfinite(px).all():
            r = int(max(8, 90 / max(z[0], 1) * 8)); cx, cy = int(px[0, 0]), int(px[0, 1])
            yy, xx = np.mgrid[-r:r, -r:r].astype(np.float32); d = np.sqrt(xx ** 2 + yy ** 2) / r
            glow = np.clip(1 - d, 0, 1) ** 2.5
            rgb = np.stack([glow * 255, glow * 200, glow * 120], -1).astype(np.uint8)
            layers.append(Layer(40.0, np.dstack([rgb, np.zeros((2 * r, 2 * r), np.uint8)]), cx - r, cy - r, "lamp", "add"))
        return layers

    def ground_mask(self, s):
        return self._ground(s.cam)[1]


def _stub_char_layers(state, who, mirror=False, **kw):
    pose = state.toga if who == "toga" else state.deku
    spec = rig.SPECS[who]
    J = rig.solve(pose, spec)
    cam = state.cam
    col = (225, 215, 170) if who == "toga" else (44, 74, 68)
    names = [("ankle_L", "knee_L"), ("knee_L", "hip_L"), ("ankle_R", "knee_R"), ("knee_R", "hip_R"), ("hip_L", "hip_R"),
             ("chest", "neck_base"), ("shoulder_L", "shoulder_R"), ("shoulder_L", "elbow_L"), ("elbow_L", "wrist_L"),
             ("wrist_L", "hand_L"), ("shoulder_R", "elbow_R"), ("elbow_R", "wrist_R"), ("wrist_R", "hand_R"),
             ("pelvis", "chest"), ("neck_base", "head")]
    pts = {}
    for k in {n for p in names for n in p}:
        v = np.array(J[k], float)
        if mirror:
            v[2] = -v[2]
        pts[k] = v
    keys = list(pts); P = np.array([pts[k] for k in keys])
    px, z = cam.project(P, clip=False)
    if np.any(z < 0.2):
        return []
    idx = {k: i for i, k in enumerate(keys)}
    x0 = int(max(0, px[:, 0].min() - 60)); x1 = int(min(W, px[:, 0].max() + 60))
    y0 = int(max(0, px[:, 1].min() - 90)); y1 = int(min(H, px[:, 1].max() + 60))
    if x1 <= x0 or y1 <= y0:
        return []
    cv = np.zeros((y1 - y0, x1 - x0, 4), np.uint8)
    sc = cam.fpx / float(np.mean(z))
    for a, b in names:
        pa = px[idx[a]] - (x0, y0); pb = px[idx[b]] - (x0, y0)
        cv2.line(cv, tuple(int(v) for v in pa), tuple(int(v) for v in pb), (*col, 255), max(2, int(0.07 * sc)), cv2.LINE_AA)
    hc = px[idx["head"]] - (x0, y0)
    cv2.circle(cv, (int(hc[0]), int(hc[1])), max(3, int(rig.SPECS[who].head_r * sc)), (*col, 255), -1, cv2.LINE_AA)
    rgb = (cv[..., :3].astype(np.uint16) * cv[..., 3:4] // 255).astype(np.uint8)
    cv = np.dstack([rgb, cv[..., 3]])
    return [Layer(float(np.mean(z)), cv, x0, y0, who)]


class StubFx:
    """Rain streaks only (additive). Real FxRenderer replaces this."""
    def __init__(self, seed=0):
        pass

    def render(self, s, ctx):
        r = rng(77, s.f)
        n = 500
        lay = np.zeros((H, W, 4), np.uint8)
        xs = r.integers(0, W, n); ys = r.integers(0, H, n); ln = r.integers(20, 70, n)
        for x, y, l in zip(xs, ys, ln):
            cv2.line(lay, (int(x), int(y)), (int(x - l * 0.15), int(y + l)), (70, 80, 100, 0), 1, cv2.LINE_AA)
        return [Layer(0.5, lay, 0, 0, "rain", "add")]

    def impact_frame(self, state, rgb, masks):
        g = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
        out = np.where(g[..., None] > 90, 255, 0).astype(np.uint8).repeat(3, 2)
        return out


# ----------------------------------------------------------------------------------------------------------------------
class Compositor:
    def __init__(self, seed=MASTER_SEED, allow_stub=True, reflections=True, halation=True, ca=True, vignette=True,
                 grain=2.4, verbose=True):
        self.seed = seed; self.allow_stub = allow_stub
        self.opt = dict(reflections=reflections, halation=halation, ca=ca, vignette=vignette, grain=grain)
        self.status = {}       # module -> 'real' | 'stub (reason)'
        self.timing = {}       # stage -> accumulated seconds
        self.nframes = 0
        self.errors = []       # (frame, where, traceback) of swallowed errors inside departments (fx)
        self._cache = {}
        self.verbose = verbose
        self._load()

    # ---- module loading ------------------------------------------------------------------------------------------
    def _fail(self, name, err):
        if not self.allow_stub:
            raise RuntimeError("module %s unavailable and stubs not allowed: %s" % (name, err))
        self.status[name] = "STUB (%s)" % err
        if self.verbose:
            print("[compose] WARNING %s -> stub: %s" % (name, err))

    def _load(self):
        m, e = _imp("anime.background")
        self.bg = None
        if m is not None and hasattr(m, "Background"):
            try:
                self.bg = m.Background(self.seed); self.status["background"] = "real"
            except Exception as ex:
                self._fail("background", "init %s: %s" % (type(ex).__name__, ex))
        else:
            self._fail("background", e or "no Background class")
        if self.bg is None:
            self.bg = StubBackground(self.seed)

        self.fx = None
        m, e = _imp("anime.fx")
        if m is not None and hasattr(m, "FxRenderer"):
            try:
                try:
                    self.fx = m.FxRenderer(self.seed)
                except TypeError:
                    self.fx = m.FxRenderer()
                self.status["fx"] = "real"
            except Exception as ex:
                self._fail("fx", "init %s: %s" % (type(ex).__name__, ex))
        else:
            self._fail("fx", e or "no FxRenderer class")
        if self.fx is None:
            self.fx = StubFx(self.seed)

        self.chars = {}
        for who in ("toga", "deku"):
            m, e = _imp("anime.characters." + who)
            if m is not None and hasattr(m, "render"):
                self.chars[who] = m; self.status[who] = "real"
            else:
                self._fail(who, e or "no render()")
                self.chars[who] = None

    # ---- characters ----------------------------------------------------------------------------------------------
    def _char_layers(self, who, s, sec, mirror, scale):
        mod = self.chars[who]
        if who == "toga" and not s.toga_visible:
            return []
        if who == "deku" and not s.deku_visible:
            return []
        if mod is None:
            return _stub_char_layers(s, who, mirror)
        ss = 2 if scale > 0.5 else 1
        try:
            return mod.render(s, sec, ss=ss, mirror=mirror)
        except TypeError as ex:
            if "ss" in str(ex) or "mirror" in str(ex):
                return mod.render(s, sec, mirror=mirror) if mirror else mod.render(s, sec)
            raise

    # ---- cached screen-space maps --------------------------------------------------------------------------------
    def _vignette(self, w, h):
        k = ("vig", w, h)
        if k not in self._cache:
            yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
            x = (xx - w / 2) / (w / 2); y = (yy - h / 2) / (h / 2)
            r2 = (x * x * 0.75 + y * y * 1.0) / 1.2          # ~1 at corners
            v = 1.0 - 0.30 * _smoothstep(0.25, 1.15, r2)
            self._cache[k] = v[..., None].astype(np.float32)
        return self._cache[k]

    def _ca_maps(self, w, h, px):
        k = ("ca", w, h, round(px, 3))
        if k not in self._cache:
            yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
            cx, cy = w / 2 - 0.5, h / 2 - 0.5
            rmax = np.hypot(cx, cy)
            kk = px / rmax
            mr = (np.float32(cx) + (xx - cx) * (1 + kk), np.float32(cy) + (yy - cy) * (1 + kk))
            mb = (np.float32(cx) + (xx - cx) * (1 - kk), np.float32(cy) + (yy - cy) * (1 - kk))
            self._cache[k] = (mr[0].astype(np.float32), mr[1].astype(np.float32), mb[0].astype(np.float32), mb[1].astype(np.float32))
        return self._cache[k]

    def _grain_norm(self, sigma):
        k = ("gn", sigma)
        if k not in self._cache:
            t = np.random.default_rng(1).standard_normal((256, 256)).astype(np.float32)
            self._cache[k] = 1.0 / float(cv2.GaussianBlur(t, (0, 0), sigma).std())
        return self._cache[k]

    # ---- ground info for crop -------------------------------------------------------------------------------------
    def _ground_info(self, cam, s, state, x0, y0, x1, y1, step=4):
        """Fresnel*wetness weights for the crop (render-res pixel box [x0,x1)x[y0,y1)). float32 (y1-y0, x1-x0), 0..1."""
        gw = max(2, (x1 - x0) // step); gh = max(2, (y1 - y0) // step)
        px = (x0 + (np.arange(gw) + .5) * (x1 - x0) / gw) / s
        py = (y0 + (np.arange(gh) + .5) * (y1 - y0) / gh) / s
        PX, PY = np.meshgrid(px.astype(np.float32), py.astype(np.float32))
        rz = cam.ray(PX, PY)[..., 2]
        cos = np.clip(-rz, 0, 1)
        F = np.clip((0.10 + 0.90 * (1 - cos) ** 4) * 1.15, 0, 0.9)
        wgt = (F * _smoothstep(-0.002, -0.02, rz)).astype(np.float32)
        wgt = cv2.resize(wgt, (x1 - x0, y1 - y0), interpolation=cv2.INTER_LINEAR)
        gm = None
        try:
            g = getattr(self.bg, "ground_mask", None)
            gm = g(state) if callable(g) else g
        except Exception:
            gm = None
        if gm is not None:
            gm = np.asarray(gm)
            if gm.ndim == 3:
                gm = gm[..., 0]
            gm = gm.astype(np.float32)
            if gm.max() > 1.5:
                gm = gm / 255.0
            tw, th = int(round(W * s)), int(round(H * s))
            if gm.shape != (th, tw):
                gm = cv2.resize(gm, (tw, th), interpolation=cv2.INTER_AREA)
            wgt = wgt * gm[y0:y1, x0:x1]
        return wgt

    # ---- reflections ----------------------------------------------------------------------------------------------
    def _reflection_layer(self, who, s, sec, scale, w, h):
        mir = self._char_layers(who, s, sec, True, scale)
        if not mir:
            return None
        # composite mirrored layers into a transparent premultiplied float buffer (crop to union bbox)
        scaled = [_scale_layer(L, scale) for L in sorted(mir, key=lambda l: -l.depth)]
        bx0 = max(0, min(x for _, x, _ in scaled)); by0 = max(0, min(y for _, _, y in scaled))
        bx1 = min(w, max(x + a.shape[1] for a, x, _ in scaled)); by1 = min(h, max(y + a.shape[0] for a, _, y in scaled))
        if bx1 - bx0 < 4 or by1 - by0 < 4:
            return None
        pad = int(12 * scale) + 2
        cx0 = max(0, bx0 - pad); cy0 = max(0, by0 - pad); cx1 = min(w, bx1 + pad); cy1 = min(h, by1 + pad)
        buf = np.zeros((cy1 - cy0, cx1 - cx0, 4), np.float32)
        for a, x, y in scaled:
            ys0 = max(y, cy0); ys1 = min(y + a.shape[0], cy1); xs0 = max(x, cx0); xs1 = min(x + a.shape[1], cx1)
            if ys1 <= ys0 or xs1 <= xs0:
                continue
            src = a[ys0 - y:ys1 - y, xs0 - x:xs1 - x].astype(np.float32)
            reg = buf[ys0 - cy0:ys1 - cy0, xs0 - cx0:xs1 - cx0]
            reg *= (1 - src[..., 3:4] / 255.0); reg += src
        cam = s.cam
        pose = s.toga if who == "toga" else s.deku
        root = np.array(pose.root, float); foot = np.array([root[0], root[1], 0.0])
        cp, cz = cam.project(foot[None], clip=False)
        contact_y = float(cp[0, 1]) * scale - cy0
        hpx = max(20.0, 1.6 * cam.fpx / max(cz[0], 0.3) * scale)

        # --- distance blur (vertical-heavy) blended by distance below the contact line
        row = np.arange(buf.shape[0], dtype=np.float32)[:, None, None]
        wdist = np.clip((row - contact_y) / (0.9 * hpx), 0, 1)
        b0 = cv2.GaussianBlur(buf, (0, 0), sigmaX=max(0.4, 0.8 * scale), sigmaY=max(0.4, 1.2 * scale))
        b1 = cv2.GaussianBlur(buf, (0, 0), sigmaX=max(0.6, 3.0 * scale), sigmaY=max(0.8, 9.0 * scale))
        buf = b0 * (1 - wdist) + b1 * wdist
        buf *= (1.0 - 0.55 * wdist)

        # --- ripple + wobble displacement
        ch, cw = buf.shape[:2]
        gx = np.zeros((ch, cw), np.float32); gy = np.zeros((ch, cw), np.float32)
        L = 16.0
        rain = float(s.light.get("rain_density", 0.7)) if s.light else 0.7
        drops = []
        n_new = int(70 * (0.3 + rain))
        for g in range(s.f - int(L) + 1, s.f + 1):
            r = np.random.default_rng((max(g, 0) + 100000, 11))
            P = np.stack([r.uniform(-10, 10, n_new), r.uniform(6, 62, n_new), np.zeros(n_new)], 1)
            am = r.uniform(0.5, 1.0, n_new)
            age = np.full(n_new, float(s.f - g))
            drops.append(np.column_stack([P, am, age]))
        D = np.concatenate(drops, 0)
        dp, dz = cam.project(D[:, :3], clip=True)
        ok = np.isfinite(dp).all(1) & (dz > 0.5)
        D = D[ok]; dp = dp[ok] * scale; dz = dz[ok]
        if len(D):
            ray_dir = (D[:, :3] - cam.eye); ray_dir /= np.linalg.norm(ray_dir, axis=1, keepdims=True)
            q = np.clip(-ray_dir[:, 2], 0.05, 1.0)           # vertical foreshortening of ground ellipses
            rpx = 0.42 * cam.fpx / dz * scale
            cxs = (dp[:, 0] - cx0).astype(np.float64); cys = (dp[:, 1] - cy0).astype(np.float64)
            sel = (cxs > -rpx * 1.8) & (cxs < cw + rpx * 1.8) & (cys > -rpx * q * 1.8) & (cys < ch + rpx * q * 1.8) & (rpx > 1.0)
            if sel.any():
                _ripple_k(gx, gy, cxs[sel], cys[sel], rpx[sel].astype(np.float64), np.maximum(rpx[sel] * q[sel], 1.0).astype(np.float64),
                          D[sel, 4].astype(np.float64), (D[sel, 3] * 7.0 * scale).astype(np.float64), L)
        yy = (np.arange(ch, dtype=np.float32) + cy0)[:, None]
        xx = (np.arange(cw, dtype=np.float32) + cx0)[None, :]
        wob = np.sin(yy / max(3.0 * scale, 1.0) * 0.9 + s.f * 0.55 + xx * 0.004) * 1.4 * scale
        mapy = (np.arange(ch, dtype=np.float32)[:, None] + gy * 1.6).astype(np.float32)
        mapx = (np.arange(cw, dtype=np.float32)[None, :] + gx + wob).astype(np.float32)
        buf = cv2.remap(buf, mapx, mapy, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)

        # --- Fresnel x wetness weighting, darkening
        wgt = self._ground_info(cam, scale, s, cx0, cy0, cx1, cy1, step=max(2, int(4 * scale)) if scale < 1 else 4)
        buf *= (wgt[..., None] * 0.92)
        out = np.clip(buf + 0.5, 0, 255).astype(np.uint8)
        return Layer(4.95e4, out, cx0, cy0, who + "_reflection", "over")

    # ---- distortion -----------------------------------------------------------------------------------------------
    @staticmethod
    def _apply_distort(frame, circles, rings, scale):
        """Shockwave refraction. circles: [(center_px, radius_px, strength_px)] (fx ctx['distort']),
        rings: [dict(center, rx, ry, width, strength)] (ctx['distort_rings'], ground ellipses). Full-res pixel units."""
        specs = []
        for c in circles or []:
            try:
                (cx, cy), R, st = c
                specs.append((cx, cy, R, R, max(0.12 * R + 6.0, 8.0), st))
            except Exception:
                continue
        for r in rings or []:
            try:
                specs.append((r["center"][0], r["center"][1], max(r["rx"], 1.0), max(r["ry"], 1.0), max(r["width"], 4.0), r["strength"] * 0.7))
            except Exception:
                continue
        specs = [(cx * scale, cy * scale, rx * scale, ry * scale, wd * scale, st * scale) for cx, cy, rx, ry, wd, st in specs if abs(st) > 0.3]
        if not specs:
            return frame
        h, w = frame.shape[:2]
        bx0 = bx1 = by0 = by1 = None
        boxes = []
        for cx, cy, rx, ry, wd, st in specs:
            x0 = int(max(0, cx - rx - 3 * wd - abs(st))); x1 = int(min(w, cx + rx + 3 * wd + abs(st)))
            y0 = int(max(0, cy - ry - 3 * wd - abs(st))); y1 = int(min(h, cy + ry + 3 * wd + abs(st)))
            boxes.append((x0, y0, x1, y1))
        X0 = min(b[0] for b in boxes); Y0 = min(b[1] for b in boxes); X1 = max(b[2] for b in boxes); Y1 = max(b[3] for b in boxes)
        if X1 - X0 < 4 or Y1 - Y0 < 4:
            return frame
        dx = np.zeros((Y1 - Y0, X1 - X0), np.float32); dy = np.zeros_like(dx)
        for (cx, cy, rx, ry, wd, st), (x0, y0, x1, y1) in zip(specs, boxes):
            if x1 <= x0 or y1 <= y0:
                continue
            yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32)
            ex = xx - cx; ey = yy - cy
            u = ex / rx; v = ey / ry
            rr = np.sqrt(u * u + v * v) + 1e-4
            d = (rr - 1.0) * np.sqrt(rx * ry) / wd
            k = (0.5 * st) * np.exp(-0.5 * d * d)
            gx = u / rx; gy = v / ry; gn = np.sqrt(gx * gx + gy * gy) + 1e-6
            dx[y0 - Y0:y1 - Y0, x0 - X0:x1 - X0] -= k * gx / gn
            dy[y0 - Y0:y1 - Y0, x0 - X0:x1 - X0] -= k * gy / gn
        yy, xx = np.mgrid[Y0:Y1, X0:X1].astype(np.float32)
        out = frame.copy()
        out[Y0:Y1, X0:X1] = cv2.remap(frame, xx + dx, yy + dy, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        return out

    # ---- finishing ------------------------------------------------------------------------------------------------
    def _halation(self, F, cmask, scale):
        h, w = F.shape[:2]
        qw, qh = max(8, w // 4), max(8, h // 4)
        small = cv2.resize(F, (qw, qh), interpolation=cv2.INTER_AREA)
        mx = small.max(2); lum = small @ np.array([0.3, 0.59, 0.11], np.float32)
        v = 0.6 * mx + 0.4 * lum
        m = np.clip((v - 175.0) / 80.0, 0, 1) ** 1.6
        if cmask is not None:
            cm = cv2.resize(cmask, (qw, qh), interpolation=cv2.INTER_AREA).astype(np.float32) / 255.0
            cm = cv2.dilate(cm, np.ones((5, 5), np.uint8))
            m = m * (1 - 0.9 * np.clip(cm, 0, 1))
        if m.max() < 0.02:
            return F
        e = small * m[..., None]
        halo = np.zeros_like(e)
        for sig, wt in ((2.5, 0.40), (7.0, 0.30), (18.0, 0.22)):
            sg = sig * scale if scale < 1 else sig
            halo += wt * cv2.GaussianBlur(e, (0, 0), max(0.8, sg))
        halo = cv2.resize(halo, (w, h), interpolation=cv2.INTER_LINEAR)
        halo *= np.array([1.0, 0.93, 0.86], np.float32) * 0.75
        return F + halo

    def _finish(self, F, s, f, scale, cmask, impact):
        h, w = F.shape[:2]
        T = self.timing
        t = _Timer(T)
        if not impact and self.opt["halation"]:
            F = self._halation(F, cmask, scale)
        t.lap("halation")
        if not impact and self.opt["ca"]:
            px = 0.95 * scale
            if px >= 0.3:
                mrx, mry, mbx, mby = self._ca_maps(w, h, px)
                R = cv2.remap(F[..., 0], mrx, mry, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
                B = cv2.remap(F[..., 2], mbx, mby, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
                F = np.dstack([R, F[..., 1], B])
        t.lap("ca")
        if self.opt["vignette"]:
            F = F * self._vignette(w, h)
        t.lap("vignette")
        amp = self.opt["grain"]
        if amp > 0:
            r = np.random.default_rng((f, 7))
            g = r.standard_normal((h, w), dtype=np.float32)
            sig = 0.62
            g = cv2.GaussianBlur(g, (0, 0), sig) * self._grain_norm(sig)
            lum = (F @ np.array([0.3, 0.59, 0.11], np.float32)) * (1 / 255.0)
            wgt = 0.45 + 0.55 * np.clip(4.0 * lum * (1.0 - lum), 0, 1)
            F = F + (g * wgt * amp)[..., None]
        t.lap("grain")
        return F

    # ---- main -----------------------------------------------------------------------------------------------------
    def render_frame(self, f, states, secs, scale=1.0):
        s = states[f]
        T = self.timing
        tm = _Timer(T)
        w, h = int(round(W * scale)), int(round(H * scale))
        if isinstance(secs, dict):
            toga_sec, deku_sec = secs.get("toga"), secs.get("deku")
        else:
            toga_sec, deku_sec = secs
        tsec = toga_sec[f] if toga_sec is not None else None
        dsec = deku_sec[f] if deku_sec is not None else None

        if s.fade >= 0.9999 and not impact_active(s):
            self.nframes += 1
            return np.zeros((h, w, 3), np.uint8)

        bg_layers = self.bg.render(s); tm.lap("bg")
        toga_layers = self._char_layers("toga", s, tsec, False, scale); tm.lap("toga")
        deku_layers = self._char_layers("deku", s, dsec, False, scale); tm.lap("deku")
        # full-res character alpha masks (fx reads ctx['char_masks'] in full-res pixel coordinates)
        fmasks = {}
        for who, lay in (("toga", toga_layers), ("deku", deku_layers)):
            m = np.zeros((H, W), np.uint8)
            for L in lay:
                _alpha_max_k(m, L.rgba, L.x0, L.y0)
            fmasks[who] = m
        ctx = {"f": f, "scale": scale, "bg": self.bg, "toga_layers": toga_layers, "deku_layers": deku_layers,
               "distort": None, "char_masks": fmasks}
        fx_layers = self.fx.render(s, ctx) or []
        for name, tb in ctx.get("fx_errors", []) or []:
            self.errors.append((f, "fx." + str(name), tb))
        tm.lap("fx")

        layers = list(bg_layers) + list(toga_layers) + list(deku_layers) + list(fx_layers)
        if self.opt["reflections"] and (toga_layers or deku_layers):
            for who, sec, vis in (("toga", tsec, bool(toga_layers)), ("deku", dsec, bool(deku_layers))):
                if vis:
                    R = self._reflection_layer(who, s, sec, scale, w, h)
                    if R is not None:
                        layers.append(R)
        tm.lap("reflect")

        F = np.zeros((h, w, 3), np.float32)
        cmask = np.zeros((h, w), np.uint8)
        masks = {"toga": np.zeros((h, w), np.uint8), "deku": np.zeros((h, w), np.uint8)}
        for L in sorted(layers, key=lambda l: -l.depth):
            a, x0, y0 = _scale_layer(L, scale)
            if L.mode == "add":
                _add_k(F, a, x0, y0)
            else:
                _over_k(F, a, x0, y0)
        for who in ("toga", "deku"):
            masks[who] = fmasks[who] if scale == 1.0 else cv2.resize(fmasks[who], (w, h), interpolation=cv2.INTER_AREA)
        np.maximum(masks["toga"], masks["deku"], out=cmask)
        np.clip(F, 0, 255, out=F)
        tm.lap("blit")

        impact = impact_active(s)
        if impact:
            rgb8 = np.clip(F + 0.5, 0, 255).astype(np.uint8)
            m = dict(masks); m["all"] = cmask
            res = self.fx.impact_frame(s, rgb8, m)
            if res is not None:
                res = np.asarray(res)
                if res.dtype != np.uint8:
                    res = np.clip(res * (255.0 if res.max() <= 1.0 else 1.0) + 0.5, 0, 255).astype(np.uint8)
                if res.shape[:2] != (h, w):
                    res = cv2.resize(res, (w, h), interpolation=cv2.INTER_AREA)
                F = res.astype(np.float32)
            tm.lap("impact")
        else:
            F = self._apply_distort(F, ctx.get("distort"), ctx.get("distort_rings"), scale)
            tm.lap("distort")
            # flashes
            fx_flash = any(("flash" in (L.name or "")) and L.depth < 1.0 for L in fx_layers)
            for e in ([] if fx_flash else s.fx):
                if e.get("type") == "flash":
                    t0 = e.get("t0", s.f); dur = max(1, e.get("dur", 1)); u = (s.f - t0) / dur
                    if 0 <= u < 1:
                        I = float(e.get("intensity", 1.0)) * (1 - u) ** 2
                        col = np.array(e.get("color", (255, 255, 255)), np.float32)
                        F = F * (1 - I) + col * I
        F = self._finish(F, s, f, scale, cmask if not impact else None, impact)
        tm.t = time.perf_counter()
        if s.fade > 0:
            F = F * (1.0 - float(np.clip(s.fade, 0, 1)))
        out = np.clip(F + 0.5, 0, 255).astype(np.uint8)
        tm.lap("final")
        self.nframes += 1
        return out

    def report(self):
        n = max(1, self.nframes)
        return {k: v / n for k, v in self.timing.items()}



# ----------------------------------------------------------------------------------------------------------------------
# stub states for pipeline tests
# ----------------------------------------------------------------------------------------------------------------------
def stub_states(n=N_FRAMES):
    from .camera import Camera3D
    out = []
    for f in range(n):
        t = f / FPS
        cam = Camera3D((np.array([0.0, 14.0, 1.7]) + np.array([0.5 * np.sin(t * .4), t * 0.15, 0])), (0, 30, 1.3), 35 + 10 * np.sin(t * .2))
        tp = rig.stand_pose(rig.TOGA, -1.2 + 0.4 * np.sin(t), 28.0, yaw=-90)
        dp = rig.stand_pose(rig.DEKU, 1.5, 30.0, yaw=90)
        dp.hand_R = np.array([0.5, 29.5, 1.1 + 0.2 * np.sin(t * 3)])
        st = FrameState(f=f, t=t, shot=1, cam=cam, toga=tp, deku=dp)
        st.light = {"rain_density": 0.8, "lightning": 0.0}
        st.fade = float(np.clip(1.0 - f / 24.0, 0, 1)) if f < 24 else (1.0 if f >= n - 1 else 0.0)
        if 60 <= f < 66:
            st.fx.append({"type": "flash", "t0": 60, "dur": 6, "color": (255, 255, 255), "intensity": 0.8})
        if 90 <= f < 93:
            st.impact = {"style": "bw", "t0": 90, "dur": 3}
        out.append(st)
    return out
