"""Shared data contracts between departments."""
from dataclasses import dataclass, field
import numpy as np
from .rig import CharPose
from .camera import Camera3D

@dataclass
class Layer:
    """A drawn element. rgba = PREMULTIPLIED uint8 (h,w,4) patch placed at (x0,y0) of the W x H frame.
    depth = z_cam metres of the layer's representative depth (for interleaving back-to-front; larger = farther).
    mode 'over' (premultiplied over) or 'add' (rgb added, alpha ignored: glows)."""
    depth: float
    rgba: np.ndarray
    x0: int = 0
    y0: int = 0
    name: str = ""
    mode: str = "over"

@dataclass
class FrameState:
    f: int
    t: float                         # seconds
    shot: int
    cam: Camera3D
    toga: CharPose
    deku: CharPose
    toga_vel: np.ndarray = field(default_factory=lambda: np.zeros(3))     # world m/s of pelvis
    deku_vel: np.ndarray = field(default_factory=lambda: np.zeros(3))
    toga_visible: bool = True
    deku_visible: bool = True
    fade: float = 0.0                # 0 = normal .. 1 = fully black (fades handled by compositor)
    hold: bool = False               # director marks a held pose
    # ---- lighting (world space). all 0..1 unless noted
    light: dict = field(default_factory=dict)
    #   'lightning': sky/ambient flash intensity; 'lightning_dir': world dir TO the flash
    #   'streetlights': {id: intensity}  (flicker)    'deku_glow': 0..1 (turquoise key from Deku)   'moon_dir': unit vec
    # ---- fx events active this frame (dicts; see CONTRACT.md for schema). Each has t0 (start frame) so fx are stateless.
    fx: list = field(default_factory=list)
    # ---- Blackwhip tendrils: list of dict(origin='back'|'shoulder_L'|..., tip=(x,y,z), emerge=0..1, curl=0..1, seed=int, width=m, anchor=(x,y,z)|None)
    whip: list = field(default_factory=list)
    # ---- persistent environment damage active at this frame (list of dict(kind, pos, radius, t0, seed, ...))
    damage: list = field(default_factory=list)
    impact: object = None            # None | dict(style='bw_turq'|'bw'|'white'|'bw_red', t0, dur)  full-frame impact-drawing override
    extras: dict = field(default_factory=dict)
