"""Premultiplied-RGBA compositing helpers (float32 frame buffer, RGB 0..1 or 0..255 -- we use 0..255 float32)."""
import numpy as np
from .config import W, H
from .state import Layer

def new_frame(rgb=(0, 0, 0)):
    f = np.empty((H, W, 3), np.float32); f[:] = np.asarray(rgb, np.float32); return f

def blit(dst, layer):
    """composite Layer onto dst (H,W,3 float32 0..255) in place."""
    a = layer.rgba; h, w = a.shape[:2]
    x0, y0 = layer.x0, layer.y0
    sx0, sy0 = max(0, -x0), max(0, -y0); dx0, dy0 = max(0, x0), max(0, y0)
    dx1, dy1 = min(W, x0 + w), min(H, y0 + h)
    if dx1 <= dx0 or dy1 <= dy0: return dst
    src = a[sy0:sy0 + (dy1 - dy0), sx0:sx0 + (dx1 - dx0)].astype(np.float32)
    region = dst[dy0:dy1, dx0:dx1]
    if layer.mode == "add":
        region += src[..., :3]
    else:
        region *= (1.0 - src[..., 3:4] / 255.0); region += src[..., :3]
    np.clip(region, 0, 255 if layer.mode != "add" else 1e9, out=region)
    return dst

def composite(base_rgb, layers):
    """base (H,W,3 float32) ; layers sorted far->near by .depth (descending depth). returns float32 frame."""
    out = base_rgb
    for L in sorted(layers, key=lambda l: -l.depth):
        blit(out, L)
    return out

def to_premult_uint8(rgba_float01_straight):
    """straight-alpha float (h,w,4) 0..1 -> premultiplied uint8."""
    a = rgba_float01_straight; p = np.empty(a.shape, np.uint8)
    p[..., :3] = np.clip(a[..., :3] * a[..., 3:4] * 255.0 + 0.5, 0, 255); p[..., 3] = np.clip(a[..., 3] * 255.0 + 0.5, 0, 255); return p

def cairo_to_layer(surface, x0=0, y0=0, depth=10.0, name="", ss=1):
    """cairo ARGB32 surface (premultiplied BGRA in memory, little endian) -> Layer (premult RGBA uint8), Lanczos downsample by ss."""
    import cv2
    buf = np.frombuffer(surface.get_data(), np.uint8).reshape(surface.get_height(), surface.get_stride() // 4, 4)[:, :surface.get_width()]
    rgba = buf[..., [2, 1, 0, 3]].copy()          # BGRA -> RGBA (still premultiplied)
    if ss > 1:
        rgba = cv2.resize(rgba, (rgba.shape[1] // ss, rgba.shape[0] // ss), interpolation=cv2.INTER_AREA if False else cv2.INTER_LANCZOS4)
        rgba = np.minimum(rgba, rgba[..., 3:4])   # keep premultiplied validity after Lanczos ringing
    return Layer(depth, rgba, x0, y0, name)
