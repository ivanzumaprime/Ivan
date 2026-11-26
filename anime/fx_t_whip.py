"""test: blackwhip"""
import sys, time, numpy as np, cv2
from . import fx_testlib as T, rig
from .fx import FxRenderer

fx = FxRenderer()
which = sys.argv[1] if len(sys.argv) > 1 else "close"
ofa = float(sys.argv[2]) if len(sys.argv) > 2 else 0.0
cam = T.SHOTS[which]()
frames = []
for i, f in enumerate(range(30, 38)):
    em = min(1.0, (i + 1) / 6.0) if i < 6 else 1.0
    whips = [
        dict(origin="back", tip=(1.0, 36.5, 3.0), emerge=em, curl=0.5, seed=3, width=0.08, anchor=None),
        dict(origin="shoulder_R", tip=(5.5, 35.0, 2.4), emerge=em, curl=0.25, seed=7, width=0.07, anchor=(6.2, 36.0, 2.6) if i >= 6 else None),
        dict(origin="wrist_L", tip=(0.5, 30.5, 0.4), emerge=em, curl=0.8, seed=11, width=0.05, anchor=None),
        dict(origin="shoulder_L", tip=(2.0, 31.5, 2.8), emerge=em, curl=0.15, seed=5, width=0.07, anchor=None),
    ]
    st = T.make_state(f, cam, ofa=ofa if ofa > 0 else None, whip=whips, yaw=170)
    st.light["rain_density"] = 0.0
    ctx = {"fx_debug": True}
    t0 = time.time(); img, layers = T.render_frame(fx, st, ctx=ctx); dt = time.time() - t0
    print(f, round(dt, 2), {k: round(v, 2) for k, v in ctx["fx_timing"].items()}, ctx.get("fx_errors"))
    frames.append(img)
T.save(frames[-1], f"whip_{which}.png")
T.save(frames[-1][250:850, 700:1500], f"whip_{which}_crop.png")
T.sheet(frames, f"whip_{which}_sheet.png", cols=4, scale=0.5)
