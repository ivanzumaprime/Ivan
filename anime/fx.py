"""FX / sakuga department entry point.

    fxr = FxRenderer(seed)
    layers = fxr.render(state, ctx=None)           # list[Layer]  (premultiplied RGBA uint8, depth = z_cam metres; mode 'add' = glow)
    rgb    = fxr.impact_frame(state, frame_rgb, masks)

Every effect is a pure function of (state, f - t0, seed). `ctx` (dict, optional) is READ for 'char_masks' ({'toga': HxW, 'deku': HxW})
and WRITTEN with: ctx['distort'] = [(center_px, radius_px, strength_px), ...], ctx['distort_rings'] (ellipse version),
ctx['fx_timing'] (seconds per module).  See the docstring of `FxRenderer.render` and the module docs for layer depth conventions.
"""
import time
import numpy as np
from .config import W, H, PAL
from .state import Layer
from .fx_common import View, hrng, ease_out
from .fx_rain import Rain, ground_splashes

# ---- depth conventions (z_cam metres; larger = farther; compositor draws far -> near) -------------------------------------
SKY_FLASH_DEPTH = 9.9e5     # additive sky flash: just in FRONT of the opaque sky (1e6) so every skyline/building draws over it
SKY_BOLT_DEPTH = 9.8e5      # hand-drawn lightning bolt: in front of sky/flash but behind all city layers
GROUND_FX_DEPTH = 4.9e4     # ground splashes / ground rings: just in front of the ground plane (5e4), behind everything standing on it
FLASH_DEPTH = 0.01          # full-frame flash overlay: nearest
SPEEDLINE_DEPTH = 0.2


class FxRenderer:
    def __init__(self, seed=20260611):
        self.seed = int(seed)
        self.rain = Rain(self.seed)
        self.timing = {}

    # ------------------------------------------------------------------ air fields (shared by rain + compositor distortion)
    def _fields(self, view, f):
        s = view.s
        fields, distort, rings = [], [], []
        for e in (s.fx or []):
            try:
                t = e.get("type")
                if t not in ("air_distort", "shockwave", "impact"):
                    continue
                age = f - int(e["t0"]); dur = max(1, int(e.get("dur", 8)))
                if age < 0 or age > dur + (6 if t != "air_distort" else 0):
                    continue
                pos = np.asarray(e["pos"], float)
                p, z = view.p1(pos)
                if not np.isfinite(p).all() or z < 0.1:
                    continue
                ps = view.ps(pos); u = min(1.0, age / dur)
                if t == "air_distort":
                    R = float(e.get("radius", 3.0)) * ps * (0.35 + 0.9 * ease_out(u)); k = (1 - u) * 0.9
                    fields.append(dict(c=p, R=R, k=k, Rf=R * 0.85))
                    distort.append((tuple(map(float, p)), float(R * 0.85), float(40 * (1 - u))))
                elif t == "shockwave":
                    rad = float(e.get("radius", 4.0)); st = float(e.get("strength", 0.7))
                    r_now = rad * ease_out(u)
                    R = max(r_now * ps, 30.0) * 1.15; k = (1 - u) ** 0.8 * (0.5 + 0.6 * st)
                    fields.append(dict(c=p, R=R, k=k, Rf=r_now * ps))
                    distort.append((tuple(map(float, p)), float(r_now * ps), float(55 * st * (1 - u) ** 0.8)))
                    # ground ellipse
                    pg = pos.copy()
                    e1 = view.proj(pg + np.array([r_now, 0, 0])); e2 = view.proj(pg + np.array([0, r_now, 0]))
                    rx = abs(float(e1[0][0, 0] - p[0])) if np.isfinite(e1[0]).all() else r_now * ps
                    ry = abs(float(e2[0][0, 1] - p[1])) if np.isfinite(e2[0]).all() else r_now * ps * 0.3
                    rings.append(dict(center=tuple(map(float, p)), rx=float(rx), ry=float(ry), width=float(0.12 * r_now * ps + 6), strength=float(55 * st * (1 - u) ** 0.8)))
                elif t == "impact":
                    st = float(e.get("strength", 0.6))
                    R = (0.9 + 1.8 * st) * ps * (0.5 + 0.7 * ease_out(u)); k = (1 - u) * 0.8 * (0.4 + st)
                    fields.append(dict(c=p, R=R, k=k, Rf=None))
                    if age <= 6:
                        distort.append((tuple(map(float, p)), float(R * 0.7), float(30 * st * (1 - u))))
            except Exception:
                continue
        # fast moving characters push the rain along their motion
        for who, vel in (("toga", s.toga_vel), ("deku", s.deku_vel)):
            try:
                if not getattr(s, who + "_visible"):
                    continue
                v = np.asarray(vel, float); sp = float(np.linalg.norm(v))
                if sp < 3.5:
                    continue
                pose = getattr(s, who)
                pos = np.asarray(pose.root, float)
                p, z = view.p1(pos); p2, _ = view.p1(pos + v * 0.08)
                if not (np.isfinite(p).all() and np.isfinite(p2).all()) or z < 0.2:
                    continue
                ps = view.ps(pos)
                R = 1.9 * ps
                masks = (view.ctx or {}).get("char_masks") or {}
                m = masks.get(who)
                if m is not None:
                    ys, xs = np.nonzero(m[::8, ::8])
                    if len(xs) > 10:
                        R = max(R, 0.6 * max(xs.max() - xs.min(), ys.max() - ys.min()) * 8)
                        p = np.array([xs.mean() * 8, ys.mean() * 8])
                push = (p2 - p) * 2.5
                fields.append(dict(c=p, R=R, k=min(1.0, sp / 18.0), Rf=None, push=push))
            except Exception:
                continue
        return fields, distort, rings

    # ------------------------------------------------------------------ main entry
    def render(self, state, ctx=None):
        """All effect layers for this FrameState.

        Depth conventions (z_cam metres): rain_far = farthest character + 14, rain_mid = nearest character - 0.6, rain_near = 1.6,
        sky flash/bolt just in front of opaque sky (9.9e5 / 9.8e5), ground splashes 4.9e4, electricity/whip at their Deku depth (+-0.15),
        impacts/debris/smoke at their world position depth (impacts pulled 0.3 m toward camera), speed lines 0.2, flash overlay 0.01.
        """
        if ctx is None:
            ctx = {}
        f = int(state.f)
        view = View(state, ctx)
        tm = {}
        out = []

        def run(name, fn):
            t0 = time.perf_counter()
            try:
                r = fn()
                if r:
                    out.extend(r)
            except Exception:
                import traceback
                if ctx.get("fx_debug"):
                    traceback.print_exc()
                ctx.setdefault("fx_errors", []).append((name, traceback.format_exc(limit=3)))
            tm[name] = time.perf_counter() - t0

        fields, distort, rings = self._fields(view, f)
        ctx["distort"] = distort; ctx["distort_rings"] = rings
        run("rain", lambda: self.rain.render(view, fields, f))
        run("splash", lambda: ground_splashes(view, f, self.seed, float((state.light or {}).get("rain_density", 0.8))))
        import importlib
        for label in ("sky", "elec", "whip", "burst", "debris", "smoke"):
            try:
                mod = importlib.import_module(f"{__package__}.fx_{label}")
            except ImportError as ex:
                if f"fx_{label}" in str(ex):
                    continue
                raise
            run(label, lambda mod=mod: mod.render(self, view, f))
        ctx["fx_timing"] = tm
        self.timing = tm
        return out

    def impact_frame(self, state, frame_rgb, masks):
        from . import fx_impactframe
        return fx_impactframe.impact_frame(self, state, frame_rgb, masks)


if __name__ == "__main__":
    from . import fx_testlib as T
    fx = FxRenderer()
    st = T.make_state(10, "mid")
    ctx = {"fx_debug": True}
    t0 = time.time()
    img, layers = T.render_frame(fx, st, ctx=ctx)
    print("render", time.time() - t0, ctx.get("fx_timing"), ctx.get("fx_errors"))
    print(T.save(img, "t_rain.png"))
