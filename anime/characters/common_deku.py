"""Drawing toolkit for DARK DEKU (owned by the deku department).

Everything here is deterministic and resolution independent: polygons are numpy (N,2) float arrays in FRAME pixel
coordinates, the Canvas maps them onto a cropped, supersampled pycairo surface.

Contents
  * small math / noise / colour helpers
  * Canvas (cropped ss surface), polygon + tapered-stroke fills (variable width ink lines built as filled polygons)
  * Ribbon (a tube seen in 2D: per-station centre / normal / left+right half widths)
  * cel-shading helpers: terminators computed from camera-space light directions (blob, tube), rim crescents
  * LightRig built from FrameState.light
"""
import math
import numpy as np
import cairo
import cv2

TAU = 2.0 * math.pi


# ----------------------------------------------------------------------------------------------------------------
# math / noise / colour
# ----------------------------------------------------------------------------------------------------------------
def nrm(v):
    v = np.asarray(v, float)
    n = np.linalg.norm(v)
    return v / n if n > 1e-12 else v


def nrm2(v):
    v = np.asarray(v, float)
    n = np.linalg.norm(v, axis=-1, keepdims=True)
    return v / np.maximum(n, 1e-9)


def lerp(a, b, t):
    return a + (b - a) * t


def clamp(x, a=0.0, b=1.0):
    return a if x < a else (b if x > b else x)


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a + 1e-12), 0, 1)
    return t * t * (3 - 2 * t)


def hash01(*ints):
    """deterministic hash -> [0,1)"""
    h = 2166136261
    for i in ints:
        h ^= (int(i) + 0x9E3779B9) & 0xFFFFFFFF
        h = (h * 16777619) & 0xFFFFFFFF
        h ^= h >> 13
        h = (h * 0x5bd1e995) & 0xFFFFFFFF
        h ^= h >> 15
    return (h & 0xFFFFFF) / float(0x1000000)


def wob(t, seed=0, f=1.0):
    """smooth deterministic noise in about [-1,1]."""
    p1, p2, p3 = hash01(seed, 1) * TAU, hash01(seed, 2) * TAU, hash01(seed, 3) * TAU
    return (0.55 * math.sin(t * f * 1.00 + p1) + 0.30 * math.sin(t * f * 2.17 + p2) + 0.15 * math.sin(t * f * 4.31 + p3))


def wob_arr(t, seed=0, f=1.0):
    t = np.asarray(t, float)
    p1, p2, p3 = hash01(seed, 1) * TAU, hash01(seed, 2) * TAU, hash01(seed, 3) * TAU
    return 0.55 * np.sin(t * f + p1) + 0.30 * np.sin(t * f * 2.17 + p2) + 0.15 * np.sin(t * f * 4.31 + p3)


def mixc(a, b, t):
    t = float(t)
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


def addc(a, b, k=1.0):
    return tuple(min(255.0, a[i] + b[i] * k) for i in range(3))


def rot2(v, ang):
    c, s = math.cos(ang), math.sin(ang)
    v = np.asarray(v, float)
    return np.stack([v[..., 0] * c - v[..., 1] * s, v[..., 0] * s + v[..., 1] * c], -1)


def perp(v):
    v = np.asarray(v, float)
    return np.stack([-v[..., 1], v[..., 0]], -1)


# ----------------------------------------------------------------------------------------------------------------
# canvas
# ----------------------------------------------------------------------------------------------------------------
class Canvas:
    """Cropped supersampled cairo surface; all drawing coordinates are FRAME pixels."""

    def __init__(self, x0, y0, w, h, ss=2):
        self.x0, self.y0, self.w, self.h, self.ss = int(x0), int(y0), int(w), int(h), int(ss)
        self.surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, self.w * self.ss, self.h * self.ss)
        self.ctx = cairo.Context(self.surf)
        self.ctx.scale(self.ss, self.ss)
        self.ctx.translate(-self.x0, -self.y0)
        self.ctx.set_antialias(cairo.ANTIALIAS_BEST)
        self.ctx.set_line_join(cairo.LINE_JOIN_ROUND)
        self.ctx.set_line_cap(cairo.LINE_CAP_ROUND)

    def rgb(self, c, a=1.0):
        self.ctx.set_source_rgba(c[0] / 255.0, c[1] / 255.0, c[2] / 255.0, a)


def path_poly(ctx, pts, close=True):
    pts = np.asarray(pts, float)
    if len(pts) < 2:
        return
    ctx.move_to(float(pts[0, 0]), float(pts[0, 1]))
    for p in pts[1:]:
        ctx.line_to(float(p[0]), float(p[1]))
    if close:
        ctx.close_path()


def fill_poly(cv, pts, c, a=1.0):
    ctx = cv.ctx
    cv.rgb(c, a)
    path_poly(ctx, pts)
    ctx.fill()


def path_smooth(ctx, pts, close=True, tension=0.5):
    """catmull-rom -> cairo bezier through pts"""
    P = np.asarray(pts, float)
    n = len(P)
    if n < 3:
        path_poly(ctx, P, close)
        return
    ctx.move_to(*P[0])
    rng = range(n) if close else range(n - 1)
    for i in rng:
        p0 = P[(i - 1) % n] if (close or i > 0) else P[i]
        p1 = P[i]
        p2 = P[(i + 1) % n]
        p3 = P[(i + 2) % n] if (close or i + 2 < n) else P[(i + 1) % n]
        c1 = p1 + (p2 - p0) * tension / 3.0 * 1.0
        c2 = p2 - (p3 - p1) * tension / 3.0 * 1.0
        ctx.curve_to(c1[0], c1[1], c2[0], c2[1], p2[0], p2[1])
    if close:
        ctx.close_path()


def circle_pts(c, r, n=14, a0=0.0):
    a = a0 + np.arange(n) * TAU / n
    return np.stack([c[0] + r * np.cos(a), c[1] + r * np.sin(a)], 1)


def hull(pts):
    P = np.asarray(pts, np.float32).reshape(-1, 1, 2)
    if len(P) < 3:
        return P.reshape(-1, 2).astype(float)
    h = cv2.convexHull(P)
    return h.reshape(-1, 2).astype(float)


def capsule_poly(p0, r0, p1, r1, n=8):
    return hull(np.vstack([circle_pts(p0, r0, n), circle_pts(p1, r1, n)]))


def poly_area(P):
    x, y = P[:, 0], P[:, 1]
    return 0.5 * float(np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y))


def poly_center(P):
    return np.asarray(P, float).mean(0)


def resample_poly(P, n, closed=True):
    P = np.asarray(P, float)
    Q = np.vstack([P, P[:1]]) if closed else P
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]
    if d[-1] < 1e-9:
        return np.repeat(P[:1], n, 0)
    s = np.linspace(0, d[-1], n, endpoint=not closed)
    return np.stack([np.interp(s, d, Q[:, 0]), np.interp(s, d, Q[:, 1])], 1)


def bbox_of(polys, pad=0.0):
    a = np.vstack([np.asarray(p, float).reshape(-1, 2) for p in polys if p is not None and len(p)])
    a = a[np.isfinite(a).all(1)]
    return a[:, 0].min() - pad, a[:, 1].min() - pad, a[:, 0].max() + pad, a[:, 1].max() + pad


# ----------------------------------------------------------------------------------------------------------------
# variable-width ink strokes (filled polygons built from offset curves)
# ----------------------------------------------------------------------------------------------------------------
def _normals(P, closed):
    P = np.asarray(P, float)
    n = len(P)
    if closed:
        t = np.roll(P, -1, 0) - np.roll(P, 1, 0)
    else:
        t = np.empty_like(P)
        t[1:-1] = P[2:] - P[:-2]
        t[0] = P[1] - P[0]
        t[-1] = P[-1] - P[-2]
    t = nrm2(t)
    return np.stack([t[:, 1], -t[:, 0]], 1)    # right-hand normal in pixel coords (y down) -> "outward" for CCW-in-screen


def stroke_polys(P, w, closed=False, bias=0.0, miter=1.8):
    """P (N,2), w (N,) full widths. returns (A,B) offset curves; A = +n side, B = -n side. bias in [-1,1] shifts the line."""
    P = np.asarray(P, float)
    w = np.broadcast_to(np.asarray(w, float), (len(P),))
    N = _normals(P, closed)
    if len(P) >= 3:
        # miter correction: scale by 1/cos(half-angle) with clamp
        if closed:
            a = np.roll(P, 1, 0)
            b = np.roll(P, -1, 0)
        else:
            a = np.vstack([P[:1], P[:-1]])
            b = np.vstack([P[1:], P[-1:]])
        t1 = nrm2(P - a)
        t2 = nrm2(b - P)
        dd = np.clip((t1 * t2).sum(1), -1, 1)
        half = np.sqrt(np.maximum((1 + dd) / 2, 1e-3))
        sc = np.clip(1.0 / half, 1.0, miter)
        N = N * sc[:, None]
    hi = P + N * (w * 0.5 * (1 + bias))[:, None]
    lo = P - N * (w * 0.5 * (1 - bias))[:, None]
    return hi, lo


def fill_stroke(cv, P, w, c, a=1.0, closed=False, bias=0.0):
    """filled variable width stroke along P (N,2) with widths w (px)."""
    P = np.asarray(P, float)
    if len(P) < 2:
        return
    hi, lo = stroke_polys(P, w, closed, bias)
    ctx = cv.ctx
    cv.rgb(c, a)
    if closed:
        path_poly(ctx, hi)
        path_poly(ctx, lo[::-1])
        ctx.set_fill_rule(cairo.FILL_RULE_WINDING)
    else:
        path_poly(ctx, np.vstack([hi, lo[::-1]]))
    ctx.fill()


def taper_profile(n, w0, wmax=1.0, e0=0.15, e1=0.15, power=0.7):
    """width array (n) rising from w0 at the start to wmax in the middle and back (px)."""
    t = np.linspace(0, 1, n)
    a = np.clip(t / max(e0, 1e-3), 0, 1) ** power
    b = np.clip((1 - t) / max(e1, 1e-3), 0, 1) ** power
    return w0 * np.minimum(a, b) * wmax


def fill_taper(cv, P, wmax, c, a=1.0, e0=0.25, e1=0.25, power=0.8, bias=0.0, wmin=0.0):
    P = np.asarray(P, float)
    n = len(P)
    if n < 2:
        return
    t = np.linspace(0, 1, n)
    prof = np.minimum(np.clip(t / max(e0, 1e-3), 0, 1), np.clip((1 - t) / max(e1, 1e-3), 0, 1)) ** power
    fill_stroke(cv, P, wmin + (wmax - wmin) * prof, c, a, False, bias)


def smooth_line(P, n=24, closed=False):
    """catmull-rom resample of polyline -> n points."""
    P = np.asarray(P, float)
    m = len(P)
    if m < 3:
        return resample_poly(P, n, closed=closed)
    out = []
    segs = m if closed else m - 1
    per = max(2, int(math.ceil(n / segs)))
    for i in range(segs):
        p0 = P[(i - 1) % m] if (closed or i > 0) else P[i]
        p1 = P[i]
        p2 = P[(i + 1) % m]
        p3 = P[(i + 2) % m] if (closed or i + 2 < m) else P[(i + 1) % m]
        for k in range(per):
            t = k / per
            t2, t3 = t * t, t * t * t
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    if not closed:
        out.append(P[-1])
    return np.array(out)


def ink_closed(cv, P, w0, ink, key_l=None, shade_amt=0.9, seed=0, wob_amt=0.12, a=1.0):
    """Closed contour line: thin on the lit side (outward normal facing key_l), thick on the shadow side."""
    P = np.asarray(P, float)
    if len(P) < 3:
        return
    if poly_area(P) < 0:
        P = P[::-1]
    N = _normals(P, True)
    # for a polygon with positive area in y-down coords (clockwise on screen) the right-hand normal points outward? verify:
    c = P.mean(0)
    if np.mean(((P - c) * N).sum(1)) < 0:
        N = -N
    t = np.linspace(0, TAU * 3, len(P), endpoint=False)
    wv = w0 * (1.0 + wob_amt * wob_arr(t, seed, 1.0))
    if key_l is not None:
        facing = (N * np.asarray(key_l)[None, :]).sum(1)       # +1 = toward the light
        wv = wv * (1.0 + shade_amt * 0.5 * (1 - facing) - 0.35)
    wv = np.maximum(wv, 0.35 * w0)
    # sharpness bonus: miter handled in stroke_polys
    hi = None
    # outward band: from p - 0.25 w to p + 0.75 w
    hi, lo = stroke_polys(P, wv, True, bias=0.5)
    ctx = cv.ctx
    cv.rgb(ink, a)
    path_poly(ctx, hi)
    path_poly(ctx, lo[::-1])
    ctx.set_fill_rule(cairo.FILL_RULE_WINDING)
    ctx.fill()


def ink_open(cv, P, w0, ink, key_l=None, e=0.12, a=1.0, seed=0, side=1.0, bias=0.0):
    """Open edge line with tapered ends. Thicker where the normal faces away from the key light."""
    P = np.asarray(P, float)
    if len(P) < 2:
        return
    n = len(P)
    t = np.linspace(0, 1, n)
    prof = np.minimum(np.clip(t / max(e, 1e-3), 0, 1), np.clip((1 - t) / max(e, 1e-3), 0, 1)) ** 0.6
    wv = w0 * (0.45 + 0.55 * prof) * (1.0 + 0.10 * wob_arr(t * 9, seed, 1.0))
    if key_l is not None:
        N = _normals(P, False) * side
        facing = (N * np.asarray(key_l)[None, :]).sum(1)
        wv = wv * (0.7 + 0.45 * (1 - facing))
    wv = wv * (0.25 + 0.75 * prof)
    fill_stroke(cv, P, wv, ink, a, False, bias)


# ----------------------------------------------------------------------------------------------------------------
# Ribbon: a tube seen in 2D
# ----------------------------------------------------------------------------------------------------------------
class Ribbon:
    def __init__(self, c, wl, wr, z=None, axis3=None):
        c = np.asarray(c, float)
        self.c = c
        self.n_pts = len(c)
        n = _normals(c, False)
        # degenerate tangents -> carry the previous normal
        t = np.empty_like(c)
        t[1:-1] = c[2:] - c[:-2]
        t[0] = c[1] - c[0]
        t[-1] = c[-1] - c[-2]
        ln = np.linalg.norm(t, axis=1)
        good = ln > 1e-3
        if not good.any():
            n[:] = (1.0, 0.0)
        else:
            idx = np.where(good)[0]
            for i in range(len(c)):
                if not good[i]:
                    j = idx[np.argmin(np.abs(idx - i))]
                    n[i] = n[j]
        # smooth the normals a little to avoid kinks
        self.n = nrm2(n)
        self.wl = np.asarray(wl, float) * np.ones(len(c))
        self.wr = np.asarray(wr, float) * np.ones(len(c))
        self.z = z
        self.axis3 = axis3          # (N,3) camera-space unit axes of the tube at each station (or None)

    def pos(self, u):
        """points at cross coordinate u (scalar or (N,)) in [-1,1]: +1 = left edge (+n side)."""
        u = np.asarray(u, float) * np.ones(self.n_pts)
        off = np.where(u >= 0, u * self.wl, u * self.wr)
        return self.c + self.n * off[:, None]

    def left(self):
        return self.c + self.n * self.wl[:, None]

    def right(self):
        return self.c - self.n * self.wr[:, None]

    def _cap(self, end, k=6):
        i = -1 if end else 0
        ctr = self.c[i] + self.n[i] * (self.wl[i] - self.wr[i]) * 0.5
        r = 0.5 * (self.wl[i] + self.wr[i])
        # tangent pointing outward from the ribbon at this end
        t = np.array([self.n[i][1], -self.n[i][0]])
        j = i - 1 if end else i + 1
        d = self.c[i] - self.c[j]
        if np.dot(t, d) < 0:
            t = -t
        a0 = math.atan2(self.n[i][1], self.n[i][0])
        # go from +n side through t to -n side
        sgn = 1.0 if (self.n[i][0] * t[1] - self.n[i][1] * t[0]) > 0 else -1.0
        ang = a0 + sgn * np.linspace(0, math.pi, k + 2)[1:-1]
        return np.stack([ctr[0] + r * np.cos(ang), ctr[1] + r * np.sin(ang)], 1)

    def poly(self, caps=(True, True)):
        L = self.left()
        R = self.right()[::-1]
        parts = [L]
        if caps[1]:
            parts.append(self._cap(True))
        parts.append(R)
        if caps[0]:
            parts.append(self._cap(False)[::-1] if False else self._cap(False))
        return np.vstack(parts)

    def band(self, u0, u1):
        """polygon of the band between cross coordinates u0 and u1 (arrays or scalars)."""
        a = self.pos(u0)
        b = self.pos(u1)
        return np.vstack([a, b[::-1]])

    def sub(self, s0, s1, n=None):
        """sub-ribbon between fractional stations s0..s1 (0..1 along length)"""
        N = self.n_pts
        s = np.linspace(s0, s1, n or max(3, int(round((s1 - s0) * (N - 1))) + 1)) * (N - 1)
        i0 = np.clip(np.floor(s).astype(int), 0, N - 2)
        f = (s - i0)[:, None]
        c = self.c[i0] * (1 - f) + self.c[i0 + 1] * f
        r = Ribbon.__new__(Ribbon)
        r.c = c
        r.n_pts = len(c)
        r.n = nrm2(self.n[i0] * (1 - f) + self.n[i0 + 1] * f)
        r.wl = self.wl[i0] * (1 - f[:, 0]) + self.wl[i0 + 1] * f[:, 0]
        r.wr = self.wr[i0] * (1 - f[:, 0]) + self.wr[i0 + 1] * f[:, 0]
        r.z = None if self.z is None else self.z[i0] * (1 - f[:, 0]) + self.z[i0 + 1] * f[:, 0]
        r.axis3 = None if self.axis3 is None else nrm2(self.axis3[i0] * (1 - f) + self.axis3[i0 + 1] * f)
        return r

    def at(self, s):
        """centre point, normal, widths at fractional length s"""
        N = self.n_pts
        x = clamp(s, 0, 1) * (N - 1)
        i0 = min(int(x), N - 2)
        f = x - i0
        c = self.c[i0] * (1 - f) + self.c[i0 + 1] * f
        n = nrm(self.n[i0] * (1 - f) + self.n[i0 + 1] * f)
        wl = self.wl[i0] * (1 - f) + self.wl[i0 + 1] * f
        wr = self.wr[i0] * (1 - f) + self.wr[i0 + 1] * f
        return c, n, wl, wr


# ----------------------------------------------------------------------------------------------------------------
# lights
# ----------------------------------------------------------------------------------------------------------------
class Light:
    """d: unit vector TOWARD the light in CAMERA space (x right, y up, z away from camera)."""
    __slots__ = ("d", "col", "k", "kind", "lpx")

    def __init__(self, d, col, k, kind):
        self.d = nrm(d)
        self.col = tuple(col)
        self.k = float(k)
        self.kind = kind
        self.lpx = np.array([self.d[0], -self.d[1]])     # screen (pixel) direction toward the light, y down
        n = np.linalg.norm(self.lpx)
        self.lpx = self.lpx / n if n > 1e-6 else np.array([0.0, -1.0])


class LightRig:
    """key = strongest directional light (moon / lightning / street). rims = other lights, glow = turquoise own light."""

    def __init__(self, lights, glow=0.0, flash=0.0):
        self.lights = sorted(lights, key=lambda l: -l.k)
        self.key = self.lights[0] if self.lights else Light((0, 0.7, 0.7), (111, 143, 200), 0.5, "moon")
        self.rims = self.lights[1:]
        self.glow = float(glow)
        self.flash = float(flash)


def build_lights(light, cam, pos, energy=0.0, mirror=False):
    """light: FrameState.light dict (or None); cam: Camera3D; pos: world position of the character (for streetlights)."""
    from .. import world as W_
    light = light or {}
    R = cam.R
    out = []

    def wdir(v):
        v = np.asarray(v, float).copy()
        if mirror:
            v[2] = -v[2]
        return R @ nrm(v)

    moon = light.get("moon_dir", W_.MOON_DIR)
    out.append(Light(wdir(moon), (111, 143, 200), 0.62, "moon"))
    lg = float(light.get("lightning", 0.0) or 0.0)
    if lg > 0.02:
        out.append(Light(wdir(light.get("lightning_dir", W_.LIGHTNING_DIR)), (207, 224, 255), 0.55 + 0.9 * lg, "lightning"))
    sl = light.get("streetlights", None)
    if sl is None:
        sl = {2: 0.55}
    best = []
    for sid, inten in sl.items():
        if sid not in W_.STREETLIGHTS:
            continue
        info = W_.STREETLIGHTS[sid]
        if info.get("dead", False) or inten <= 0.02:
            continue
        p = np.asarray(info["pos"], float)
        d = p - np.asarray(pos, float)
        dist = float(np.linalg.norm(d))
        k = float(inten) * 1.0 / (1.0 + (dist / 14.0) ** 2) * 1.35
        best.append((k, d))
    best.sort(key=lambda x: -x[0])
    for k, d in best[:1]:
        out.append(Light(wdir(d), (242, 194, 122), 0.30 + 0.45 * min(k, 1.0), "street"))
    glow = max(float(light.get("deku_glow", 0.0) or 0.0), float(energy))
    return LightRig(out, glow=glow, flash=lg)


# ----------------------------------------------------------------------------------------------------------------
# cel shading primitives
# ----------------------------------------------------------------------------------------------------------------
def tint_pal(pal, rig):
    """returns dict(base, sh1, sh2, hi) tinted by the lighting situation (lightning bleaches, moon cools)."""
    base, sh1, sh2, hi = pal["base"], pal["sh1"], pal["sh2"], pal["hi"]
    fl = rig.flash
    k = rig.key
    if k.kind == "moon":
        base = mixc(base, (111, 143, 200), 0.05)
    if fl > 0.02:
        base = mixc(base, mixc(hi, (225, 236, 255), 0.5), 0.45 * min(fl, 1.0))
        sh1 = mixc(sh1, base, 0.35 * min(fl, 1.0))
        sh2 = mixc(sh2, sh1, 0.25 * min(fl, 1.0))
    return dict(base=base, sh1=sh1, sh2=sh2, hi=hi)


def blob_terminator(center, Ra, Rb, L, wob_seed=0, wob_amt=0.06, n=22):
    """polygon (px) of the SHADOW region of an ellipse-like blob for light L; Ra = radius along light direction, Rb across."""
    l = L.lpx
    e2 = np.array([-l[1], l[0]])
    Lz = float(np.clip(L.d[2], -1, 1))
    b = np.linspace(-1.25, 1.25, n)
    inside = np.sqrt(np.maximum(1 - np.minimum(np.abs(b), 1) ** 2, 0))
    a = Lz * inside + wob_amt * wob_arr(b * 3.1, wob_seed, 1.0) * (inside > 0.01)
    pts = [center + l * (a[i] * Ra) + e2 * (b[i] * Rb) for i in range(n)]
    far = [center - l * (3.0 * Ra) + e2 * (1.25 * Rb), center - l * (3.0 * Ra) - e2 * (1.25 * Rb)]
    return np.vstack([np.array(pts), np.array(far)[::-1] if False else np.array(far)])


def tube_terminator(rib, L, wob_seed=0, wob_amt=0.07, offset=0.0):
    """polygon of the shadow band of a tube ribbon for light L. Uses per-station camera-space axes (rib.axis3)."""
    N = rib.n_pts
    ax = rib.axis3
    d = L.d
    ut = np.zeros(N)
    sd = np.zeros(N)
    full = np.zeros(N, bool)
    none = np.zeros(N, bool)
    v = np.array([0.0, 0.0, 1.0])
    for i in range(N):
        e = ax[i]
        s = np.cross(e, v)
        sn = np.linalg.norm(s)
        if sn < 0.25:
            # axis nearly along view: treat like a blob (use whole thing: lit if light toward camera)
            if d[2] < 0:
                none[i] = True
            else:
                full[i] = True
            continue
        s = s / sn
        f = np.cross(s, e)
        if f[2] > 0:
            f = -f
        A = float(f @ d)
        B = float(s @ d)
        ab = math.hypot(A, B)
        if ab < 1e-4:
            none[i] = True
            continue
        if abs(B) < 1e-4:
            t0 = -1.0 if A > 0 else 1.0
            sg = 1.0
            Bs = 1.0
        else:
            t0 = -A * (1.0 if B > 0 else -1.0) / ab
            Bs = B
        s_px = np.array([s[0], -s[1]])
        sigma = 1.0 if float(s_px @ rib.n[i]) >= 0 else -1.0
        sd[i] = -(1.0 if Bs > 0 else -1.0) * sigma
        ut[i] = sigma * t0
    # wobble + offset
    t = np.linspace(0, 1, N)
    ut = ut + wob_amt * wob_arr(t * 7.0, wob_seed, 1.0) + offset * (-sd)
    ut = np.clip(ut, -1.0, 1.0)
    # build polygon station by station; handle sign changes by splitting into runs of equal sd
    polys = []
    i = 0
    while i < N:
        if none[i]:
            i += 1
            continue
        j = i
        while j + 1 < N and not none[j + 1] and (full[j + 1] == full[i]) and (full[i] or sd[j + 1] == sd[i]):
            j += 1
        if j - i >= 1 or True:
            idx = np.arange(max(i - 1, 0) if (i > 0 and not none[i - 1]) else i, min(j + 2, N) if (j + 1 < N and not none[j + 1]) else j + 1)
            idx = np.arange(i, j + 1)
            if len(idx) == 1:
                k = idx[0]
                idx = np.array([max(k - 1, 0), k, min(k + 1, N - 1)]) if N > 2 else idx
            sub = Ribbon.__new__(Ribbon)
            if full[i]:
                polys.append(np.vstack([rib.pos(1.05)[idx], rib.pos(-1.05)[idx][::-1]]))
            else:
                s_ = sd[i]
                edge = rib.pos(s_ * 1.06)[idx]
                term = rib.pos(ut)[idx]
                polys.append(np.vstack([edge, term[::-1]]))
        i = j + 1
    return polys


def fill_shadow_blob(cv, poly, center, Ra, Rb, L, color, seed=0, a=1.0, amt=0.06):
    if L is None:
        return
    sh = blob_terminator(center, Ra, Rb, L, seed, amt)
    ctx = cv.ctx
    ctx.save()
    path_poly(ctx, poly)
    ctx.clip()
    cv.rgb(color, a)
    path_poly(ctx, sh)
    ctx.fill()
    ctx.restore()


def rim_crescent(cv, poly, L, width, color, a=1.0, clip_polys=None):
    """thin crescent on the edge of `poly` facing light L (screen dir L.lpx), optionally limited to clip_polys (shadow)."""
    ctx = cv.ctx
    l = L.lpx
    ctx.save()
    path_poly(ctx, poly)
    ctx.clip()
    if clip_polys is not None:
        for cp in clip_polys:
            path_poly(ctx, cp)
        ctx.clip()
    ctx.push_group()
    cv.rgb(color, 1.0)
    path_poly(ctx, poly)
    ctx.fill()
    ctx.set_operator(cairo.OPERATOR_DEST_OUT)
    ctx.set_source_rgba(0, 0, 0, 1)
    path_poly(ctx, np.asarray(poly) - l[None, :] * width)
    ctx.fill()
    ctx.set_operator(cairo.OPERATOR_OVER)
    ctx.pop_group_to_source()
    ctx.paint_with_alpha(a)
    ctx.restore()


def glow_rim(cv, poly, width, color, a=1.0):
    """uniform inner rim glow (turquoise) along the whole contour."""
    ctx = cv.ctx
    ctx.save()
    path_poly(ctx, poly)
    ctx.clip()
    cv.rgb(color, a)
    ctx.set_line_width(width * 2)
    path_poly(ctx, poly)
    ctx.stroke()
    ctx.restore()


def draw_cel(cv, rig, poly, pal, center, Ra, Rb, *, seed=0, ink=None, ink_w=0.0, rim=True, shadow=True,
             rib=None, flat_n=None, glow_w=0.0, sh_amt=0.06, hi_poly=None, rim_k=1.0):
    """Generic cel-shaded fill: base, key-light hard shadow (blob or tube terminator), secondary rim crescents, glow rim, ink.
    Returns the list of key shadow polygons (for callers wanting to add details inside)."""
    ctx = cv.ctx
    P = tint_pal(pal, rig)
    fill_poly(cv, poly, P["base"])
    key = rig.key
    shp = []
    if shadow:
        if rib is not None and rib.axis3 is not None:
            shp = tube_terminator(rib, key, seed, sh_amt)
        else:
            shp = [blob_terminator(center, Ra, Rb, key, seed, sh_amt)]
        ctx.save()
        path_poly(ctx, poly)
        ctx.clip()
        cv.rgb(P["sh1"])
        for sp in shp:
            path_poly(ctx, sp)
            ctx.fill()
        ctx.restore()
    if rim:
        for Lr in rig.rims:
            if Lr.d[2] < -0.45:
                continue
            w = max(1.2, min(Ra, Rb) * (0.10 + 0.14 * max(Lr.d[2], 0.0)) * Lr.k * rim_k)
            col = mixc(P["base"], Lr.col, 0.55 + 0.25 * Lr.k)
            rim_crescent(cv, poly, Lr, w, col, a=min(1.0, 0.55 + Lr.k), clip_polys=shp if shadow else None)
        # moon rim when it's not the key
    if rig.glow > 0.05 and glow_w > 0:
        glow_rim(cv, poly, glow_w * (0.6 + 0.8 * rig.glow), (60, 242, 200), a=min(0.9, 0.25 + 0.7 * rig.glow))
    if ink is not None and ink_w > 0:
        ink_closed(cv, poly, ink_w, ink, key.lpx, seed=seed)
    return shp
