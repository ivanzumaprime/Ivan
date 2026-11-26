"""Metric world layout shared by choreography, backgrounds and effects. Right-handed, +X right, +Y forward (down the avenue),
+Z up, metres. The default 'master' camera stands at about (0,-2,1.7) looking down +Y.

The avenue runs along +Y, 18 m wide (x in [-9, 9]). Ruined buildings line both sides. The fight happens around (0, 30).
Everything here is the single spatial truth; background painter builds buildings AROUND these anchors, choreography uses them for contacts."""
import numpy as np
A = lambda *v: np.array(v, float)

STREET_X = (-9.0, 9.0)           # asphalt edge to edge (sidewalks beyond up to +-11.5)
SIDEWALK_X = (-11.5, 11.5)
STREET_Y = (-20.0, 160.0)

# ---- Characters' starting marks
DEKU0 = A(3.2, 33.0, 0.0)        # Deku stands here at shot 1 (yaw +90 = facing -X toward the ledge)
LEDGE = A(-9.4, 25.0, 3.55)      # centre of Toga's seat on a broken floor slab jutting from the LEFT building (top surface z=3.55)
LEDGE_SIZE = (3.2, 2.2)          # slab (along Y, depth in X) metres; thickness 0.35
CRATER = A(0.0, 30.0, 0.0)       # Shot 8/9 climax crater centre, radius ~3.6 m
DEKU_END = A(5.6, 32.0, 0.0)     # Shot 9 marks (opposite sides of crater)
TOGA_END = A(-5.2, 28.0, 0.0)

# ---- Set pieces (centre, footprint/size, notes)
VEHICLES = {
    "bus":   dict(pos=A(5.8, 19.0, 0.0), yaw=75, size=(11.0, 2.5, 3.1), note="overturned city bus, wheels toward camera-left, leans on kerb; roof usable as a vault platform (top z~3.1 when upright; lying on side: h=2.5)"),
    "sedan": dict(pos=A(-4.8, 26.5, 0.0), yaw=20, size=(4.6, 1.8, 1.45), note="crushed sedan, roof caved, usable footing top z~1.3"),
    "van":   dict(pos=A(6.5, 38.0, 0.0), yaw=-30, size=(5.0, 2.0, 2.0), note="burnt delivery van"),
    "taxi":  dict(pos=A(-6.4, 40.5, 0.0), yaw=95, size=(4.5, 1.8, 1.45), note="nose-down taxi against the left kerb"),
}
# Broken concrete wall (Shot 7: partly destroyed by the displaced air behind Toga). Runs along Y at the left sidewalk edge.
WALL = dict(pos=A(-7.6, 33.5, 0.0), length=7.0, height=3.2, thick=0.45, axis="y",
            destroy_frame_hint=None)   # destroyed section is the middle 3 m (y in [32,35])
# Wall used in Shot 5 for the wall-run (a standing remnant of a building facade at the LEFT, facing the street)
RUN_WALL = dict(p0=A(-9.2, 16.0, 0.0), p1=A(-9.2, 24.0, 0.0), height=5.0)
# leaning slab / rubble piles usable as cover and footholds in Shot 8 (centre, radius, height)
RUBBLE = [dict(pos=A(-2.8, 31.5, 0.0), r=1.6, h=1.6), dict(pos=A(2.4, 27.8, 0.0), r=1.4, h=1.3),
          dict(pos=A(-1.2, 35.5, 0.0), r=1.9, h=2.1), dict(pos=A(1.0, 22.5, 0.0), r=1.2, h=0.9)]
STREETLIGHTS = {  # id -> (position of lamp head, base). 'flicker' = lamps that flicker; 'dead' = broken/dark
    0: dict(pos=A(-9.9, 12.0, 6.4), flicker=0.0, dead=False),
    1: dict(pos=A(9.9, 21.0, 6.4), flicker=1.0, dead=False),
    2: dict(pos=A(-9.9, 34.0, 6.4), flicker=0.6, dead=False),
    3: dict(pos=A(9.9, 47.0, 6.4), flicker=0.0, dead=True),
    4: dict(pos=A(-9.9, 60.0, 6.4), flicker=0.2, dead=False),
    5: dict(pos=A(9.9, 75.0, 6.4), flicker=0.0, dead=False),
}
MOON_DIR = _m = (lambda v: v / np.linalg.norm(v))(A(-0.4, -0.35, 0.85))    # unit vector TOWARD the moon (cool key, from back-left-above)
LIGHTNING_DIR = (lambda v: v / np.linalg.norm(v))(A(0.2, 0.7, 0.7))

# ---- Persistent damage schedule (frame at which each appears; background paints it from then on). Choreo may append.
from .config import fr
DAMAGE = [
    dict(kind="cracks", pos=A(-9.0, 26.0, 0.0), radius=1.4, t0=fr(15.4), seed=11),            # Toga's launch from the ledge (cracked slab edge)
    dict(kind="cracks", pos=A(1.2, 29.2, 0.0), radius=3.2, t0=fr(33.6), seed=12),             # Shot 6 ground punch beside Toga
    dict(kind="wall_break", pos=A(-7.6, 33.5, 0.0), radius=1.6, t0=fr(40.8), seed=13),       # Shot 7 wall destroyed
    dict(kind="crater", pos=CRATER.copy(), radius=3.6, t0=fr(51.5), seed=14),                 # Shot 8 climax
]
