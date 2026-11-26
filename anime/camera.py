"""Metric pinhole camera. World: right-handed, +X right, +Y forward, +Z up, metres.
Camera space: x_cam = right, y_cam = up, z_cam = depth (forward, positive in front). Pixel y points DOWN.
"""
import numpy as np
from .config import W as _W, H as _H, NEAR

def _norm(v):
    v = np.asarray(v, float); n = np.linalg.norm(v)
    return v / n if n > 1e-12 else v

class Camera3D:
    def __init__(self, eye, target, focal_mm=35.0, roll_deg=0.0, W=_W, H=_H,
                 sensor_w_mm=36.0, shift=(0.0, 0.0), up=(0, 0, 1)):
        self.eye = np.asarray(eye, float); self.target = np.asarray(target, float)
        self.focal_mm = float(focal_mm); self.roll_deg = float(roll_deg)
        self.W, self.H = W, H; self.sensor_w_mm = sensor_w_mm
        self.shift = tuple(shift)   # principal point shift, fraction of W/H (off-centre framing)
        self._up = np.asarray(up, float)
        self._build()

    def _build(self):
        f = _norm(self.target - self.eye)
        up = self._up
        if abs(np.dot(f, up)) > 0.9999: up = np.array([0, 1.0, 0])
        r = _norm(np.cross(f, up)); u = np.cross(r, f)
        a = np.radians(self.roll_deg); c, s = np.cos(a), np.sin(a)
        r, u = c * r + s * u, -s * r + c * u
        self.right, self.upv, self.fwd = r, u, f
        self.R = np.stack([r, u, f])            # world->cam rotation (rows)
        self.fpx = self.focal_mm / self.sensor_w_mm * self.W
        self.cx = self.W / 2 + self.shift[0] * self.W
        self.cy = self.H / 2 + self.shift[1] * self.H
        self.K = np.array([[self.fpx, 0, self.cx], [0, -self.fpx, self.cy], [0, 0, 1.0]])

    # ---- transforms -------------------------------------------------------
    def world_to_cam(self, P):
        P = np.atleast_2d(np.asarray(P, float)); return (P - self.eye) @ self.R.T

    def project(self, P, clip=True):
        """world (N,3) -> (px (N,2), z_cam (N,)). Points with z<NEAR get nan when clip=True."""
        C = self.world_to_cam(P); z = C[:, 2]
        zs = np.where(z >= NEAR, z, np.nan) if clip else np.where(np.abs(z) < 1e-9, 1e-9, z)
        px = np.stack([self.cx + self.fpx * C[:, 0] / zs, self.cy - self.fpx * C[:, 1] / zs], 1)
        return px, z

    def project_one(self, p):
        px, z = self.project(np.asarray(p, float)[None], clip=False); return px[0], float(z[0])

    def pixel_scale(self, p):
        """pixels per metre at world point p (perspective foreshortening scale)."""
        z = float(self.world_to_cam(p)[0, 2]); return self.fpx / max(z, NEAR)

    def ray(self, px, py):
        """unit world ray directions for pixel arrays (same shape)."""
        x = (np.asarray(px) - self.cx) / self.fpx; y = -(np.asarray(py) - self.cy) / self.fpx
        d = x[..., None] * self.right + y[..., None] * self.upv + self.fwd
        return d / np.linalg.norm(d, axis=-1, keepdims=True)

    # ---- planes -----------------------------------------------------------
    def plane_homography(self, p0, e1, e2):
        """3x3 mapping UV plane coords (u metres along e1, v metres along e2) -> pixels.
        K @ [R e1, R e2, R (p0-eye)]   (exactly as specified)."""
        R = self.R
        M = np.stack([R @ np.asarray(e1, float), R @ np.asarray(e2, float), R @ (np.asarray(p0, float) - self.eye)], 1)
        return self.K @ M

    def uv_to_px_matrix(self, p0, e1, e2, uv_origin_px, px_per_m):
        """Homography from a texture's pixel coords (col,row) to screen pixels, texture rows increasing = -e2 ... see warp_texture."""
        raise NotImplementedError("use warp_plane_texture")

    def warp_plane_texture(self, tex, p0, e1, e2, size_m, out_shape=None, flags=None, border=0):
        """Warp RGBA/RGB texture (rows = v, cols = u; row 0 = v=size_m[1] (top), col 0 = u=0) lying on the plane
        p(u,v)=p0+u*e1+v*e2, u in [0,size_m[0]], v in [0,size_m[1]], into the screen. Returns array (H,W,C)."""
        import cv2
        th, tw = tex.shape[:2]
        Huv = self.plane_homography(p0, e1, e2)
        # texture px (c, r) -> (u, v) : u = c/tw*sw ; v = (1 - r/th)*sh
        sw, sh = size_m
        T = np.array([[sw / tw, 0, 0], [0, -sh / th, sh], [0, 0, 1.0]])
        Hm = Huv @ T
        oh, ow = out_shape or (self.H, self.W)
        return cv2.warpPerspective(tex, Hm, (ow, oh), flags=flags if flags is not None else cv2.INTER_LINEAR,
                                   borderMode=cv2.BORDER_CONSTANT, borderValue=border)

    def plane_depth_map(self, n, d, shape=None):
        """Exact ray-plane depth z_cam per pixel for plane n.x = d (world). NaN where behind camera / parallel."""
        h, w = shape or (self.H, self.W)
        ys, xs = np.mgrid[0:h, 0:w].astype(np.float32)
        rays = self.ray(xs + 0.5, ys + 0.5)
        denom = rays @ np.asarray(n, float); t = (d - float(np.dot(n, self.eye))) / np.where(np.abs(denom) < 1e-9, np.nan, denom)
        t = np.where(t > 0, t, np.nan)
        zc = (rays * t[..., None]) @ self.fwd                    # depth along optical axis
        return zc.astype(np.float32)

    def ground_world(self, px, py, z0=0.0):
        """world point where pixel ray hits plane z=z0 (nan if none)."""
        r = self.ray(px, py); t = (z0 - self.eye[2]) / np.where(np.abs(r[..., 2]) < 1e-9, np.nan, r[..., 2])
        t = np.where(t > 0, t, np.nan); return self.eye + r * t[..., None]

    def fog(self, z, density=0.012):
        """exponential distance fog factor in [0,1] (1 = fully fogged)."""
        return 1.0 - np.exp(-density * np.maximum(z, 0))

    def mirrored_about_ground(self, z0=0.0):
        """camera reflected about plane z=z0 (for planar reflections)."""
        e = self.eye.copy(); e[2] = 2 * z0 - e[2]
        t = self.target.copy(); t[2] = 2 * z0 - t[2]
        return Camera3D(e, t, self.focal_mm, -self.roll_deg, self.W, self.H, self.sensor_w_mm, self.shift, up=(0, 0, -1))

    def copy(self):
        return Camera3D(self.eye.copy(), self.target.copy(), self.focal_mm, self.roll_deg, self.W, self.H,
                        self.sensor_w_mm, self.shift, self._up.copy())

    @staticmethod
    def lerp(a, b, t):
        return Camera3D(a.eye + (b.eye - a.eye) * t, a.target + (b.target - a.target) * t,
                        a.focal_mm + (b.focal_mm - a.focal_mm) * t, a.roll_deg + (b.roll_deg - a.roll_deg) * t,
                        a.W, a.H, a.sensor_w_mm, (a.shift[0] + (b.shift[0] - a.shift[0]) * t, a.shift[1] + (b.shift[1] - a.shift[1]) * t))


def clip_polyline_near(C, near=NEAR):
    """Clip a polyline given in CAMERA space (N,3) against z>=near. Returns list of sub-polylines (camera space)."""
    out, cur = [], []
    for i in range(len(C)):
        p = C[i]; inside = p[2] >= near
        if i > 0:
            q = C[i - 1]; qin = q[2] >= near
            if inside != qin:
                t = (near - q[2]) / (p[2] - q[2]); cur_pt = q + (p - q) * t
                if qin: cur.append(cur_pt); out.append(np.array(cur)); cur = []
                else: cur = [cur_pt]
        if inside: cur.append(p)
    if len(cur) > 1: out.append(np.array(cur))
    return out


def ease(t, kind="inout"):
    t = float(np.clip(t, 0, 1))
    if kind == "in": return t * t * t
    if kind == "out": return 1 - (1 - t) ** 3
    if kind == "inout": return t * t * (3 - 2 * t)
    if kind == "inout5": return t * t * t * (t * (6 * t - 15) + 10)
    return t


class CameraPath:
    """Keyframed camera: keys = [(frame, eye, target, focal_mm, roll_deg[, shift]), ...]. Catmull-Rom through keys
    with per-segment easing 'ease' ('lin','inout','in','out'). Evaluate with .at(frame)."""
    def __init__(self, keys, ease_kind="inout"):
        self.keys = sorted(keys, key=lambda k: k[0]); self.ease_kind = ease_kind

    def at(self, f):
        ks = self.keys
        if f <= ks[0][0]: k = ks[0]; return self._mk(k)
        if f >= ks[-1][0]: k = ks[-1]; return self._mk(k)
        for i in range(len(ks) - 1):
            if ks[i][0] <= f <= ks[i + 1][0]:
                a, b = ks[i], ks[i + 1]
                t = (f - a[0]) / max(1e-9, (b[0] - a[0]))
                t = ease(t, self.ease_kind) if self.ease_kind != "lin" else t
                return Camera3D.lerp(self._mk(a), self._mk(b), t)

    @staticmethod
    def _mk(k):
        shift = k[5] if len(k) > 5 else (0, 0)
        return Camera3D(k[1], k[2], k[3], k[4], shift=shift)
