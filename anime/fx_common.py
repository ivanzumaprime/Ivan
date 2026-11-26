"""Shared helpers for the FX department (fx.py, fx_*.py). Pure functions of (state, seed); no global mutable state."""
import numpy as np, cairo, cv2
from .config import W, H, NEAR, PAL, rng as _rng
from .state import Layer

# ---------------------------------------------------------------- colours
def c01(c):
    return tuple(float(x) / 255.0 for x in c)

OFA = {k: c01(v) for k, v in PAL["ofa"].items()}
OFA["deep_body"] = (0.035, 0.40, 0.40)
WHIP = {k: c01(v) for k, v in PAL["whip"].items()}
INK = c01(PAL["ink"])
LIGHTNING_C = c01(PAL["lightning"])


def lerp_c(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


# ---------------------------------------------------------------- rng / hashing
def hrng(seed, *salt):
    """Deterministic generator for (seed, salts...)."""
    return _rng(int(seed) & 0x7FFFFFFF, *[int(x) & 0x7FFFFFFF for x in salt])


def hash01(a, b=0):
    """vectorised integer hash -> [0,1). a,b integer arrays/scalars."""
    a = np.asarray(a, np.int64); b = np.asarray(b, np.int64)
    h = (a * 73856093) ^ (b * 19349663) ^ 0x5bd1e995
    h = (h ^ (h >> 13)) * 1274126177
    h = (h ^ (h >> 16)) & 0xFFFFFF
    return h.astype(np.float64) / float(0x1000000)


def ease_out(t):
    t = float(np.clip(t, 0, 1)); return 1 - (1 - t) ** 3


def ease_out_arr(t):
    t = np.clip(t, 0, 1); return 1 - (1 - t) ** 3


def smooth(t):
    t = np.clip(t, 0, 1); return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- geometry
def norm2(v):
    v = np.asarray(v, float); n = np.linalg.norm(v)
    return v / n if n > 1e-9 else np.array([1.0, 0.0])


def perp2(v):
    return np.array([-v[1], v[0]])


def rot2(v, ang):
    c, s = np.cos(ang), np.sin(ang)
    return np.array([c * v[0] - s * v[1], s * v[0] + c * v[1]])


def zigzag(r, p0, p1, amp, seg_len, flip=0.78):
    """Sharp jagged polyline p0->p1 (anime lightning kinks): random segment lengths, alternating lateral offsets."""
    p0 = np.asarray(p0, float); p1 = np.asarray(p1, float)
    d = p1 - p0; L = float(np.linalg.norm(d))
    if L < 1e-6:
        return np.array([p0, p1])
    n = int(np.clip(L / max(seg_len, 1.0), 2, 40))
    lens = r.uniform(0.35, 1.7, n); ts = np.concatenate([[0], np.cumsum(lens) / lens.sum()])
    nrm = perp2(d / L)
    sgn = np.empty(n + 1); sgn[0] = r.choice([-1, 1])
    for i in range(1, n + 1):
        sgn[i] = -sgn[i - 1] if r.random() < flip else sgn[i - 1]
    offs = amp * r.uniform(0.25, 1.0, n + 1) * sgn
    offs[0] = 0; offs[-1] = 0
    return p0[None] + d[None] * ts[:, None] + nrm[None] * offs[:, None]


def ribbon(pts, widths):
    """variable-width ribbon around polyline -> closed polygon (2N,2)."""
    pts = np.asarray(pts, float); n = len(pts)
    if n < 2:
        return pts
    t = np.empty_like(pts)
    t[1:-1] = pts[2:] - pts[:-2]; t[0] = pts[1] - pts[0]; t[-1] = pts[-1] - pts[-2]
    ln = np.linalg.norm(t, axis=1, keepdims=True); ln[ln < 1e-9] = 1
    t = t / ln; nrm = np.stack([-t[:, 1], t[:, 0]], 1)
    w = np.broadcast_to(np.asarray(widths, float), (n,))[:, None] * 0.5
    return np.concatenate([pts + nrm * w, (pts - nrm * w)[::-1]], 0)


def poly_path(cr, pts, close=True):
    pts = np.asarray(pts, float)
    if len(pts) < 2:
        return
    cr.move_to(float(pts[0, 0]), float(pts[0, 1]))
    for p in pts[1:]:
        cr.line_to(float(p[0]), float(p[1]))
    if close:
        cr.close_path()


def catmull(P, n_per=8, closed=False):
    """Catmull-Rom spline through points P (N,D) -> (M,D)."""
    P = np.asarray(P, float)
    if len(P) < 3:
        return P
    if closed:
        Q = np.concatenate([P[-1:], P, P[:2]], 0)
    else:
        Q = np.concatenate([2 * P[:1] - P[1:2], P, 2 * P[-1:] - P[-2:-1]], 0)
    out = []
    t = np.linspace(0, 1, n_per, endpoint=False)[:, None]
    for i in range(1, len(Q) - 2):
        p0, p1, p2, p3 = Q[i - 1], Q[i], Q[i + 1], Q[i + 2]
        seg = 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t ** 2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3)
        out.append(seg)
    out.append(P[-1:] if not closed else P[:1])
    return np.concatenate(out, 0)


def blob_outline(r, cx, cy, rad, n=10, rough=0.28, squash=1.0, phase=None):
    """lobed cloud-ish closed outline (cel smoke / dust)."""
    ang = np.linspace(0, 2 * np.pi, n, endpoint=False) + (r.uniform(0, 6.28) if phase is None else phase)
    rr = rad * (1 + rough * r.uniform(-1, 1, n))
    pts = np.stack([cx + np.cos(ang) * rr, cy + np.sin(ang) * rr * squash], 1)
    return catmull(pts, 6, closed=True)


def star_polygon(r, cx, cy, r_out, r_in, n, jitter=0.35, elong=None, elong_ang=0.0, rot=None):
    """spiky burst-star polygon (hand-drawn impact): irregular spike lengths; optional elongation along elong_ang."""
    rot = r.uniform(0, 6.28) if rot is None else rot
    pts = []
    for i in range(n):
        a0 = rot + i / n * 2 * np.pi
        la = r_out * (1 + jitter * r.uniform(-1, 1) * (1.0 if i % 2 else 0.5))
        lb = r_in * (1 + 0.35 * r.uniform(-1, 1))
        if elong:
            k = 1 + elong * max(0.0, np.cos(a0 - elong_ang)) ** 2
            la *= k
        a1 = a0 + (np.pi / n) * (1 + 0.5 * r.uniform(-1, 1))
        pts.append((cx + np.cos(a0) * la, cy + np.sin(a0) * la))
        pts.append((cx + np.cos(a1) * lb, cy + np.sin(a1) * lb))
    return np.array(pts)


# ---------------------------------------------------------------- canvas
class Canvas:
    """Cairo canvas covering frame pixels [x0,x0+w) x [y0,y0+h), supersampled. Draw in FRAME pixel coordinates."""

    def __init__(self, x0, y0, w, h, ss=2):
        self.x0, self.y0, self.w, self.h, self.ss = int(x0), int(y0), int(w), int(h), int(ss)
        self.surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, self.w * self.ss, self.h * self.ss)
        self.cr = cairo.Context(self.surf)
        self.cr.scale(self.ss, self.ss); self.cr.translate(-self.x0, -self.y0)
        self.cr.set_line_join(cairo.LINE_JOIN_ROUND); self.cr.set_line_cap(cairo.LINE_CAP_ROUND)

    @staticmethod
    def from_bbox(bb, ss=2):
        if bb is None:
            return None
        x0, y0, x1, y1 = bb
        return Canvas(x0, y0, x1 - x0, y1 - y0, ss)

    def rgba(self):
        buf = np.frombuffer(self.surf.get_data(), np.uint8).reshape(self.h * self.ss, self.surf.get_stride() // 4, 4)[:, :self.w * self.ss]
        a = buf[..., [2, 1, 0, 3]]
        if self.ss > 1:
            a = cv2.resize(np.ascontiguousarray(a), (self.w, self.h), interpolation=cv2.INTER_AREA)
        return np.ascontiguousarray(a)

    def layer(self, depth, name="", mode="over"):
        return Layer(float(depth), self.rgba(), self.x0, self.y0, name, mode)


def bbox_clip(pts, margin=8):
    """bbox of points (N,2) clipped to the frame -> (x0,y0,x1,y1) ints, or None if empty/outside."""
    pts = np.asarray(pts, float).reshape(-1, 2)
    pts = pts[np.isfinite(pts).all(1)]
    if len(pts) == 0:
        return None
    x0 = max(0, int(np.floor(pts[:, 0].min() - margin))); y0 = max(0, int(np.floor(pts[:, 1].min() - margin)))
    x1 = min(W, int(np.ceil(pts[:, 0].max() + margin))); y1 = min(H, int(np.ceil(pts[:, 1].max() + margin)))
    if x1 - x0 < 2 or y1 - y0 < 2:
        return None
    return (x0, y0, x1, y1)


def bbox_union(a, b):
    if a is None: return b
    if b is None: return a
    return (min(a[0], b[0]), min(a[1], b[1]), max(a[2], b[2]), max(a[3], b[3]))


def glow_from_alpha(alpha_u8, color, gain=1.0, down=4, sigma=7.0, sigma2=None, mix2=0.0):
    """Soft additive halo: blur the (h,w) uint8 alpha of hand-drawn shapes; returns premult RGBA uint8 (alpha=glow lum) for mode='add'.
    Computed at 1/down resolution for speed."""
    h, w = alpha_u8.shape
    sm = cv2.resize(alpha_u8, (max(1, w // down), max(1, h // down)), interpolation=cv2.INTER_AREA).astype(np.float32) / 255.0
    g = cv2.GaussianBlur(sm, (0, 0), sigma)
    if sigma2:
        g = g * (1 - mix2) + cv2.GaussianBlur(sm, (0, 0), sigma2) * mix2
    g = cv2.resize(g, (w, h), interpolation=cv2.INTER_LINEAR) * gain
    out = np.empty((h, w, 4), np.uint8)
    for i in range(3):
        out[..., i] = np.clip(g * color[i] * 255.0, 0, 255).astype(np.uint8)
    out[..., 3] = np.clip(g * 255.0, 0, 255).astype(np.uint8)
    return out


def add_layer(depth, rgba, x0, y0, name):
    return Layer(float(depth), rgba, int(x0), int(y0), name, "add")


# ---------------------------------------------------------------- frame view
class View:
    """Per-frame cached helper: camera, projection, Deku joints."""

    def __init__(self, state, ctx=None):
        from . import rig
        self.s = state; self.cam = state.cam; self.ctx = ctx if ctx is not None else {}
        self._rig = rig; self._dj = None; self._tj = None
        self.light = state.light or {}

    @property
    def deku_j(self):
        if self._dj is None:
            self._dj = self._rig.solve(self.s.deku, self._rig.DEKU)
        return self._dj

    @property
    def toga_j(self):
        if self._tj is None:
            self._tj = self._rig.solve(self.s.toga, self._rig.TOGA)
        return self._tj

    def proj(self, P):
        """world point(s) -> (px (N,2), z (N,)) no clipping (nan if behind near plane)."""
        P = np.atleast_2d(np.asarray(P, float))
        px, z = self.cam.project(P, clip=True)
        return px, z

    def p1(self, P):
        px, z = self.proj(np.asarray(P, float)[None])
        return px[0], float(z[0])

    def ps(self, P):
        return self.cam.pixel_scale(np.asarray(P, float))

    def char_depth(self, who):
        c = self.s.deku if who == "deku" else self.s.toga
        return float(self.cam.world_to_cam(np.asarray(c.root, float))[0, 2])
