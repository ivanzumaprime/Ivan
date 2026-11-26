"""Shared 2D drawing helpers for the character modules (owned by the Toga department).

Everything here is deterministic and works on plain numpy point arrays in *surface pixel* coordinates
(y down).  Cairo is only used as the rasteriser; ink lines are filled polygons built from tapered
offset curves, cel shadows are hard-edged polygons clipped to the part they belong to.
"""
import math
import numpy as np
import cairo
import cv2

TAU = 2 * math.pi


# ----------------------------------------------------------------------------- colour
def mix(a, b, t):
    return tuple(float(a[i] + (b[i] - a[i]) * t) for i in range(3))


def c01(c, a=1.0):
    return (c[0] / 255.0, c[1] / 255.0, c[2] / 255.0, a)


def setc(cr, c, a=1.0):
    cr.set_source_rgba(c[0] / 255.0, c[1] / 255.0, c[2] / 255.0, a)


def scale_col(c, k):
    return tuple(max(0.0, min(255.0, x * k)) for x in c)


# ----------------------------------------------------------------------------- paths
def path_poly(cr, pts, close=True):
    p = np.asarray(pts, float)
    if len(p) < 2:
        return
    cr.move_to(p[0, 0], p[0, 1])
    for q in p[1:]:
        cr.line_to(q[0], q[1])
    if close:
        cr.close_path()


def fill_poly(cr, pts, col, a=1.0):
    if pts is None or len(pts) < 3:
        return
    path_poly(cr, pts)
    setc(cr, col, a)
    cr.fill()


def path_smooth(cr, pts, closed=True, k=1.0 / 6.0):
    """Catmull-Rom -> cubic Bezier path through pts."""
    p = np.asarray(pts, float)
    n = len(p)
    if n < 3:
        path_poly(cr, p, closed)
        return
    cr.move_to(p[0, 0], p[0, 1])
    rng = range(n) if closed else range(n - 1)
    for i in rng:
        p0 = p[(i - 1) % n] if (closed or i > 0) else p[0]
        p1 = p[i]
        p2 = p[(i + 1) % n]
        p3 = p[(i + 2) % n] if (closed or i + 2 < n) else p[-1]
        c1 = p1 + (p2 - p0) * k
        c2 = p2 - (p3 - p1) * k
        cr.curve_to(c1[0], c1[1], c2[0], c2[1], p2[0], p2[1])
    if closed:
        cr.close_path()


def catmull(pts, n=8, closed=False):
    """dense Catmull-Rom sampling through pts -> (M,2)"""
    p = np.asarray(pts, float)
    m = len(p)
    if m < 3:
        if m == 2:
            t = np.linspace(0, 1, n + 1)[:, None]
            return p[0] * (1 - t) + p[1] * t
        return p
    out = []
    rng = range(m) if closed else range(m - 1)
    ts = np.linspace(0, 1, n, endpoint=False)[:, None]
    for i in rng:
        p0 = p[(i - 1) % m] if (closed or i > 0) else p[0]
        p1 = p[i]
        p2 = p[(i + 1) % m]
        p3 = p[(i + 2) % m] if (closed or i + 2 < m) else p[-1]
        t = ts
        out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t ** 2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    if not closed:
        out.append(p[-1][None])
    return np.vstack(out)


def chaikin(pts, it=2, closed=True):
    p = np.asarray(pts, float)
    for _ in range(it):
        if closed:
            q = np.roll(p, -1, axis=0)
            a = 0.75 * p + 0.25 * q
            b = 0.25 * p + 0.75 * q
            p = np.empty((len(p) * 2, 2))
            p[0::2] = a
            p[1::2] = b
        else:
            q = p[1:]
            a = 0.75 * p[:-1] + 0.25 * q
            b = 0.25 * p[:-1] + 0.75 * q
            r = np.empty((len(a) * 2, 2))
            r[0::2] = a
            r[1::2] = b
            p = np.vstack([p[:1], r, p[-1:]])
    return p


def hull2(pts):
    p = np.asarray(pts, np.float32).reshape(-1, 1, 2)
    if len(p) < 3:
        return p.reshape(-1, 2).astype(float)
    return cv2.convexHull(p).reshape(-1, 2).astype(float)


def ellipse_pts(c, rx, ry, rot=0.0, n=20):
    a = np.linspace(0, TAU, n, endpoint=False)
    x = np.cos(a) * rx
    y = np.sin(a) * ry
    cr_, sr_ = math.cos(rot), math.sin(rot)
    return np.stack([c[0] + x * cr_ - y * sr_, c[1] + x * sr_ + y * cr_], 1)


def circle_pts(c, r, n=20):
    return ellipse_pts(c, r, r, 0.0, n)


def unit(v, eps=1e-9):
    v = np.asarray(v, float)
    n = np.linalg.norm(v, axis=-1, keepdims=True)
    return v / np.maximum(n, eps)


def perp2(v):
    """2D perpendicular (rotate +90deg in pixel space)."""
    v = np.asarray(v, float)
    return np.stack([-v[..., 1], v[..., 0]], -1)


def smooth_noise(x, y, seed=0.0):
    """smooth deterministic 2D field in [-1,1]; a pure function of position (no per-frame jitter)."""
    return (math.sin(x * 0.071 + seed * 1.7) * 0.5 + math.sin(y * 0.093 - seed * 2.3 + x * 0.021) * 0.3
            + math.sin((x + y) * 0.047 + seed) * 0.2)


# ----------------------------------------------------------------------------- tapered ink
def tapered_poly(pts, widths):
    """closed polygon of a stroke along pts (N,2) with per-point full widths (N,)"""
    p = np.asarray(pts, float)
    w = np.asarray(widths, float)
    if len(p) < 2:
        return None
    t = np.gradient(p, axis=0)
    nrm = np.linalg.norm(t, axis=1, keepdims=True)
    nrm[nrm < 1e-9] = 1.0
    t = t / nrm
    n = np.stack([-t[:, 1], t[:, 0]], 1)
    L = p + n * (w[:, None] * 0.5)
    R = p - n * (w[:, None] * 0.5)
    return np.vstack([L, R[::-1]])


def width_profile(m, w):
    """w: scalar | (a,b,c) start,mid,end | callable(t)->width ; returns (m,) widths."""
    t = np.linspace(0, 1, m)
    if callable(w):
        return np.array([w(x) for x in t])
    if np.isscalar(w):
        return np.full(m, float(w))
    w = list(w)
    if len(w) == 2:
        return w[0] + (w[1] - w[0]) * t
    a, b, c = w[0], w[1], w[2]
    # quadratic through (0,a) (0.5,b) (1,c)
    return a * (1 - t) * (1 - 2 * t) + b * 4 * t * (1 - t) + c * t * (2 * t - 1)


def draw_tapered(cr, pts, w, col, a=1.0, n=6, closed=False, smooth=True):
    p = np.asarray(pts, float)
    if len(p) < 2:
        return
    if smooth and len(p) >= 3:
        p = catmull(p, n, closed)
    wid = width_profile(len(p), w)
    wid = np.maximum(wid, 0.0)
    poly = tapered_poly(p, wid)
    if poly is None:
        return
    fill_poly(cr, poly, col, a)


def stroke_line(cr, pts, width, col, a=1.0, smooth=False, closed=False, cap=cairo.LINE_CAP_ROUND):
    p = np.asarray(pts, float)
    if len(p) < 2:
        return
    if smooth and len(p) >= 3:
        path_smooth(cr, p, closed)
    else:
        path_poly(cr, p, closed)
    cr.set_line_width(width)
    cr.set_line_cap(cap)
    cr.set_line_join(cairo.LINE_JOIN_ROUND)
    setc(cr, col, a)
    cr.stroke()


# ----------------------------------------------------------------------------- cel shading maths
def shade_bands(Lp, Lt, thr):
    """cylinder-like surface: normal at lateral offset s (in [-1,1] across the axis) is (s, sqrt(1-s^2)) in the
    (perp, toward-camera) plane; light (Lp, Lt).  Returns list of (s_lo, s_hi) intervals where shade < thr."""
    m = math.hypot(Lp, Lt)
    if m < 1e-6:
        return [(-1.0, 1.0)] if thr > 0 else []
    ratio = thr / m
    if ratio >= 1.0:
        return [(-1.0, 1.0)]
    if ratio <= -1.0:
        return []
    alpha = math.atan2(Lp, Lt)
    beta = math.acos(ratio)
    t1, t2 = alpha - beta, alpha + beta
    out = []
    hp = math.pi / 2
    if t1 > -hp:
        out.append((-1.0, math.sin(min(t1, hp))))
    if t2 < hp:
        out.append((math.sin(max(t2, -hp)), 1.0))
    return out


def strip_polys(c2, w, bands, ext=0.0, wob=None):
    """c2 (N,2) centre line (px), w (N,) half-width (px).  bands list of (s_lo,s_hi).  Returns polygons (px) that
    cover the bands across the strip (extended by `ext` px at both ends along the axis)."""
    c2 = np.asarray(c2, float)
    w = np.asarray(w, float)
    if len(c2) < 2:
        return []
    t = np.gradient(c2, axis=0)
    t = t / np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-9)
    nrm = np.stack([-t[:, 1], t[:, 0]], 1)
    if ext > 0:
        c2 = c2.copy()
        c2[0] = c2[0] - t[0] * ext
        c2[-1] = c2[-1] + t[-1] * ext
    polys = []
    for lo, hi in bands:
        lo_ = lo if lo > -0.999 else -1.6
        hi_ = hi if hi < 0.999 else 1.6
        a = c2 + nrm * (w[:, None] * lo_)
        b = c2 + nrm * (w[:, None] * hi_)
        if wob is not None:
            a = a + nrm * wob[:, None]
        polys.append(np.vstack([a, b[::-1]]))
    return polys


def sphere_shadow(c, r, l2, lt, thr, nsamp=48):
    """Polygon (px) of the region of a sphere (centre c, radius r px) where n.L < thr.  l2: light dir in pixel
    space (x right, y down) , lt: component toward the camera (|l2|^2+lt^2 = 1).  Returns polygon, 'FULL' or None."""
    L = np.array([l2[0], l2[1], lt], float)
    L = L / max(np.linalg.norm(L), 1e-9)
    if thr >= 0.999:
        return "FULL"
    if thr <= -0.999:
        return None
    # terminator circle on the sphere
    a = np.array([1.0, 0, 0]) if abs(L[0]) < 0.9 else np.array([0, 1.0, 0])
    e1 = np.cross(L, a)
    e1 /= np.linalg.norm(e1)
    e2 = np.cross(L, e1)
    s = math.sqrt(max(1 - thr * thr, 0.0))
    ph = np.linspace(0, TAU, 96, endpoint=False)
    N = thr * L[None] + s * (np.cos(ph)[:, None] * e1[None] + np.sin(ph)[:, None] * e2[None])
    vis = N[:, 2] >= 0
    # silhouette samples
    sa = np.linspace(0, TAU, 96, endpoint=False)
    sil = np.stack([np.cos(sa), np.sin(sa), np.zeros_like(sa)], 1)
    sil_sh = (sil @ L) < thr
    if not vis.any():
        # whole visible disc on one side: test centre normal
        return "FULL" if L[2] < thr else None
    # terminator arc (contiguous visible run)
    idx = np.where(vis)[0]
    # rotate so run is contiguous
    if vis.all():
        arc = N
    else:
        start = idx[np.argmax(~vis[(idx - 1) % len(vis)])] if (~vis[(idx - 1) % len(vis)]).any() else idx[0]
        order = [(start + k) % len(vis) for k in range(len(vis))]
        arc = np.array([N[i] for i in order if vis[i]])
    term = np.stack([c[0] + arc[:, 0] * r, c[1] + arc[:, 1] * r], 1)
    if sil_sh.all():
        return "FULL"
    if not sil_sh.any():
        # lit silhouette everywhere: shadow is an interior blob bounded by the terminator only (closed)
        return term if vis.all() else None
    # silhouette shadow arc, contiguous
    sidx = np.where(sil_sh)[0]
    prev_ok = ~sil_sh[(sidx - 1) % len(sil_sh)]
    st = sidx[np.argmax(prev_ok)] if prev_ok.any() else sidx[0]
    ordr = [(st + k) % len(sil_sh) for k in range(len(sil_sh))]
    sarc = np.array([sil[i] for i in ordr if sil_sh[i]])
    sp = np.stack([c[0] + sarc[:, 0] * r, c[1] + sarc[:, 1] * r], 1)
    # connect: choose orientation of sp minimising jump from term end -> sp start
    d1 = np.linalg.norm(term[-1] - sp[0]) + np.linalg.norm(sp[-1] - term[0])
    d2 = np.linalg.norm(term[-1] - sp[-1]) + np.linalg.norm(sp[0] - term[0])
    if d2 < d1:
        sp = sp[::-1]
    return np.vstack([term, sp])


# ----------------------------------------------------------------------------- ink via dilation
def ink_dilate(cr, polys, col, w_lit, w_sh, shift2, a=1.0):
    """Variable-width silhouette ink: union of (shape stroked by w_lit) and (shape shifted toward the shadow side by
    `shift2`, stroked by w_lit).  Thin on the lit side, thick on the shadow side.  Draw BEFORE the fill."""
    setc(cr, col, a)
    cr.set_line_join(cairo.LINE_JOIN_ROUND)
    cr.set_line_width(2 * w_lit)
    for p in polys:
        path_poly(cr, p)
        cr.stroke_preserve()
        cr.fill()
    sh = np.asarray(shift2, float)
    if np.linalg.norm(sh) > 0.05:
        cr.save()
        cr.translate(sh[0], sh[1])
        for p in polys:
            path_poly(cr, p)
            cr.stroke_preserve()
            cr.fill()
        cr.restore()


def clip_to_polys(cr, polys):
    cr.new_path()
    for p in polys:
        path_poly(cr, p)
    cr.clip()


# ----------------------------------------------------------------------------- view / projection
class View:
    """A cairo surface covering a bbox (px of the final frame) at supersample ss, plus projection helpers."""

    def __init__(self, cam, bbox, ss=2):
        from ..config import NEAR
        self.near = NEAR
        x0, y0, x1, y1 = [int(v) for v in bbox]
        self.cam = cam
        self.x0, self.y0 = x0, y0
        self.w, self.h = max(2, x1 - x0), max(2, y1 - y0)
        self.ss = ss
        self.surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, self.w * ss, self.h * ss)
        self.cr = cairo.Context(self.surf)
        self.cr.set_antialias(cairo.ANTIALIAS_BEST)

    def P(self, X):
        """world (N,3) -> (surface px (N,2), z_cam (N,))"""
        X = np.atleast_2d(np.asarray(X, float))
        C = (X - self.cam.eye) @ self.cam.R.T
        z = np.maximum(C[:, 2], self.near * 0.5)
        px = self.cam.cx + self.cam.fpx * C[:, 0] / z
        py = self.cam.cy - self.cam.fpx * C[:, 1] / z
        out = np.stack([(px - self.x0) * self.ss, (py - self.y0) * self.ss], 1)
        return np.clip(out, -1e5, 1e5), C[:, 2]

    def sc(self, X):
        """surface pixels per metre at world points X (N,3) -> (N,)"""
        X = np.atleast_2d(np.asarray(X, float))
        z = ((X - self.cam.eye) @ self.cam.fwd)
        return self.cam.fpx * self.ss / np.maximum(z, self.near)

    def sc1(self, p):
        return float(self.sc(np.asarray(p, float)[None])[0])

    def dirc(self, v):
        """world direction -> camera-space direction (x right, y up, z forward)"""
        return self.cam.R @ np.asarray(v, float)

    def to_layer(self, depth, name="toga"):
        from ..layers import cairo_to_layer
        return cairo_to_layer(self.surf, self.x0, self.y0, depth=depth, name=name, ss=self.ss)
