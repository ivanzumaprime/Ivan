"""test: OFA electricity sheets"""
import sys, time, numpy as np, cv2
from . import fx_testlib as T
from .fx import FxRenderer

fx = FxRenderer()
which = sys.argv[1] if len(sys.argv) > 1 else "mid"
level = float(sys.argv[2]) if len(sys.argv) > 2 else 0.6
cam = T.SHOTS[which]()
frames = []; crops = []
for f in range(20, 26):
    st = T.make_state(f, cam, ofa=level)
    st.light["rain_density"] = 0.0
    ctx = {"fx_debug": True}
    t0 = time.time(); img, layers = T.render_frame(fx, st, ctx=ctx); dt = time.time() - t0
    print(f, round(dt, 2), {k: round(v, 2) for k, v in ctx["fx_timing"].items()}, ctx.get("fx_errors"))
    frames.append(img)
    if f == 22:
        T.save(img, f"elec_{which}_{level}.png")
        J = __import__("anime.rig", fromlist=["x"]).solve(st.deku, __import__("anime.rig", fromlist=["x"]).DEKU)
        p, _ = cam.project(J["chest"][None], clip=False); cx, cy = int(p[0, 0]), int(p[0, 1])
        T.save(img[max(0, cy - 225):cy + 225, max(0, cx - 300):cx + 300], f"elec_{which}_{level}_crop.png")
T.sheet(frames, f"elec_{which}_{level}_sheet.png", cols=3, scale=0.5)
