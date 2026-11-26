"""Invisible 3D anatomical guide rig. NEVER rendered directly: character modules read the solved joints,
project them with Camera3D and draw 2D anime shapes around them.

Character-local frame: x = character's right, y = forward (facing), z = up. World placement: root (pelvis) + yaw.
yaw=0 faces world +Y; yaw=+90 faces world -X (turn left / CCW from above); yaw=-90 faces +X; yaw=180 faces -Y (toward default camera).
Angles in DEGREES. pitch>0 leans forward, roll>0 leans toward character's right, yaw>0 turns left.
"""
from dataclasses import dataclass, field, replace
import numpy as np

def _n(v):
    v = np.asarray(v, float); m = np.linalg.norm(v); return v / m if m > 1e-9 else v

def Rz(a):
    a = np.radians(a); c, s = np.cos(a), np.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1.0]])
def Rx(a):
    a = np.radians(a); c, s = np.cos(a), np.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]], float)
def Ry(a):
    a = np.radians(a); c, s = np.cos(a), np.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]], float)
def rot_axis(axis, ang):
    k = _n(axis); a = np.radians(ang); K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]])
    return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K
def orient(yaw=0, pitch=0, roll=0):
    """local->world rotation. pitch>0 = forward lean."""
    return Rz(yaw) @ Rx(-pitch) @ Ry(roll)

@dataclass(frozen=True)
class BodySpec:
    name: str; height: float
    thigh: float; shin: float; ankle_h: float; foot_len: float
    spine: float; chest: float; neck: float; head_r: float        # pelvis->chest-base, chest-base->neck-base, neck, head radius
    shoulder_w: float; hip_w: float; upper_arm: float; forearm: float; hand_len: float
    @property
    def leg(self): return self.thigh + self.shin + self.ankle_h

# Anime proportions: ~6.5-7 heads tall, slightly large heads. Toga 1.55 m, Deku 1.66 m.
TOGA = BodySpec("toga", 1.55, thigh=0.40, shin=0.40, ankle_h=0.075, foot_len=0.21,
                spine=0.17, chest=0.24, neck=0.075, head_r=0.118, shoulder_w=0.30, hip_w=0.20,
                upper_arm=0.27, forearm=0.24, hand_len=0.15)
DEKU = BodySpec("deku", 1.66, thigh=0.44, shin=0.44, ankle_h=0.08, foot_len=0.26,
                spine=0.20, chest=0.27, neck=0.085, head_r=0.122, shoulder_w=0.38, hip_w=0.23,
                upper_arm=0.30, forearm=0.28, hand_len=0.17)
SPECS = {"toga": TOGA, "deku": DEKU}

@dataclass
class CharPose:
    root: np.ndarray = field(default_factory=lambda: np.zeros(3))   # pelvis centre, world
    yaw: float = 0.0                       # body facing
    pelvis_pitch: float = 0.0; pelvis_roll: float = 0.0
    lean: float = 0.0; side_lean: float = 0.0; twist: float = 0.0      # chest relative to pelvis
    head_yaw: float = 0.0; head_pitch: float = 0.0; head_roll: float = 0.0   # relative to chest
    # wrists / ankles as WORLD positions (None -> relaxed default). IK solves elbows/knees.
    hand_L: object = None; hand_R: object = None
    foot_L: object = None; foot_R: object = None
    elbow_pole_L: object = None; elbow_pole_R: object = None     # world direction hints (None -> default)
    knee_pole_L: object = None; knee_pole_R: object = None
    wrist_roll_L: float = 0.0; wrist_roll_R: float = 0.0
    hand_dir_L: object = None; hand_dir_R: object = None         # optional world dir the hand points (None -> forearm dir)
    foot_pitch_L: float = 0.0; foot_pitch_R: float = 0.0         # >0 = toes down / heel up
    foot_yaw_L: float = 0.0; foot_yaw_R: float = 0.0             # relative to pelvis facing
    # performance / drawing hints (discrete -> switch at t>=0.5 when blending)
    hand_shape_L: str = "relaxed"; hand_shape_R: str = "relaxed"  # fist|open|relaxed|point|claw|grip|spread
    expr: str = "neutral"          # character-module-defined expression names (see their EXPRESSIONS)
    mouth: float = 0.0             # 0..1 open amount
    blink: float = 0.0             # 0 open .. 1 closed
    gaze: object = None            # world point the eyes look at (None -> head forward)
    effort: float = 0.0            # 0..1 body strain (affects pose drawing: veins, clenched teeth, breath)
    smear: float = 0.0             # 0..1 request for a smear-drawing of the limbs / body (director sets on fast frames)
    extras: dict = field(default_factory=dict)

    def copy(self): 
        d = {k: (v.copy() if isinstance(v, np.ndarray) else v) for k, v in self.__dict__.items()}
        d["extras"] = dict(self.extras); return CharPose(**d)

class Joints(dict):
    """name -> np.array(3) world positions; plus .R_pelvis/.R_chest/.R_head (local->world 3x3), palm normals etc."""

def _ik2(a, target, l1, l2, pole):
    """2-bone IK from shoulder/hip a to target; returns joint (elbow/knee), clamped end. pole = direction hint."""
    a = np.asarray(a, float); t = np.asarray(target, float); d = t - a; dist = np.linalg.norm(d)
    dist_c = float(np.clip(dist, abs(l1 - l2) + 1e-4, (l1 + l2) * 0.9995))
    dirn = _n(d) if dist > 1e-9 else np.array([0, 0, -1.0]); end = a + dirn * dist_c
    x = (dist_c ** 2 + l1 ** 2 - l2 ** 2) / (2 * dist_c); h = np.sqrt(max(l1 ** 2 - x ** 2, 0))
    p = np.asarray(pole, float); p = p - dirn * np.dot(p, dirn)
    if np.linalg.norm(p) < 1e-6: p = np.cross(dirn, [1, 0, 0]); 
    if np.linalg.norm(p) < 1e-6: p = np.cross(dirn, [0, 1, 0])
    return a + dirn * x + _n(p) * h, end

def solve(pose, spec):
    """Solve a CharPose into world joints. Returns Joints with keys:
    pelvis, spine, chest, neck, head (centre), head_top, chin, shoulder_L/R, elbow_L/R, wrist_L/R, hand_L/R (fingertip centre),
    hip_L/R, knee_L/R, ankle_L/R, toe_L/R, heel_L/R plus matrices R_pelvis,R_chest,R_head and vectors
    head_fwd, head_up, palm_n_L/R, hand_dir_L/R."""
    s = spec; J = Joints(); root = np.asarray(pose.root, float)
    Rp = orient(pose.yaw, pose.pelvis_pitch, pose.pelvis_roll)
    Rc = Rp @ orient(pose.twist, pose.lean, pose.side_lean)
    Rh = Rc @ orient(pose.head_yaw, pose.head_pitch, pose.head_roll)
    J["R_pelvis"], J["R_chest"], J["R_head"] = Rp, Rc, Rh
    J["pelvis"] = root
    J["spine"] = root + Rp @ np.array([0, 0, s.spine * 0.5]) + Rc @ np.array([0, 0, s.spine * 0.5]) - Rp @ np.array([0, 0, 0]) * 0
    J["chest"] = root + Rp @ np.array([0, 0, s.spine])                 # chest base (waist top)
    J["neck_base"] = J["chest"] + Rc @ np.array([0, 0, s.chest])
    J["neck"] = J["neck_base"]
    J["head_base"] = J["neck_base"] + Rc @ np.array([0, 0, s.neck])
    J["head"] = J["head_base"] + Rh @ np.array([0, 0.005, s.head_r * 0.95])
    J["head_top"] = J["head"] + Rh @ np.array([0, 0, s.head_r]); J["chin"] = J["head"] + Rh @ np.array([0, 0.01, -s.head_r])
    J["head_fwd"] = Rh @ np.array([0, 1.0, 0]); J["head_up"] = Rh @ np.array([0, 0, 1.0]); J["head_right"] = Rh @ np.array([1.0, 0, 0])
    for side, sg in (("L", -1), ("R", 1)):
        J["shoulder_" + side] = J["neck_base"] + Rc @ np.array([sg * s.shoulder_w / 2, 0, -0.035])
        J["hip_" + side] = root + Rp @ np.array([sg * s.hip_w / 2, 0, 0])
        # --- arm
        sh = J["shoulder_" + side]
        hand = getattr(pose, "hand_" + side)
        if hand is None:   # relaxed hang
            hand = sh + Rc @ np.array([sg * 0.05, 0.04, -(s.upper_arm + s.forearm) * 0.93])
        pole = getattr(pose, "elbow_pole_" + side)
        if pole is None: pole = Rc @ np.array([sg * 0.6, -0.7, -0.35])
        el, wr = _ik2(sh, hand, s.upper_arm, s.forearm, pole)
        J["elbow_" + side], J["wrist_" + side] = el, wr
        fd = _n(wr - el); hd = getattr(pose, "hand_dir_" + side); hd = fd if hd is None else _n(hd)
        inward = Rc @ np.array([-sg, 0.0, 0.0]); n0 = inward - hd * np.dot(inward, hd)
        if np.linalg.norm(n0) < 1e-6: n0 = Rc @ np.array([0, 1.0, 0]); n0 = n0 - hd * np.dot(n0, hd)
        n0 = rot_axis(hd, getattr(pose, "wrist_roll_" + side)) @ _n(n0)
        J["hand_dir_" + side] = hd; J["palm_n_" + side] = n0; J["hand_" + side] = wr + hd * s.hand_len
        # --- leg
        hp = J["hip_" + side]; foot = getattr(pose, "foot_" + side)
        if foot is None:
            foot = root + Rp @ np.array([sg * s.hip_w / 2 * 1.05, 0, 0]); foot = np.array([foot[0], foot[1], s.ankle_h]) 
            foot[2] = s.ankle_h
        pole = getattr(pose, "knee_pole_" + side)
        if pole is None: pole = Rp @ np.array([sg * 0.08, 1.0, 0.0])
        kn, an = _ik2(hp, foot, s.thigh, s.shin, pole)
        J["knee_" + side], J["ankle_" + side] = kn, an
        fyaw = getattr(pose, "foot_yaw_" + side); fp = getattr(pose, "foot_pitch_" + side)
        fwd = Rz(pose.yaw + fyaw) @ np.array([0, 1.0, 0])
        fwd = Rx(0) @ fwd; ang = np.radians(fp)
        toe_dir = _n(fwd * np.cos(ang) - np.array([0, 0, 1.0]) * np.sin(ang))   # fp>0 -> toes pointing down
        J["toe_" + side] = an + toe_dir * s.foot_len - np.array([0, 0, s.ankle_h]) * np.cos(ang)
        J["heel_" + side] = an - fwd * 0.05 - np.array([0, 0, s.ankle_h]) * 0.9
        J["foot_dir_" + side] = toe_dir
    return J

def stand_pose(spec, x, y, yaw=0.0, stance=1.0):
    """neutral standing pose with feet planted on z=0."""
    p = CharPose(root=np.array([x, y, spec.leg - 0.0]), yaw=yaw)
    Rp = Rz(yaw); 
    p.foot_L = np.array([x, y, spec.ankle_h]) + Rp @ np.array([-spec.hip_w / 2 * stance, 0.0, 0]) 
    p.foot_R = np.array([x, y, spec.ankle_h]) + Rp @ np.array([+spec.hip_w / 2 * stance, 0.0, 0])
    return p

_ANGLE = ("yaw", "pelvis_pitch", "pelvis_roll", "lean", "side_lean", "twist", "head_yaw", "head_pitch", "head_roll",
          "wrist_roll_L", "wrist_roll_R", "foot_pitch_L", "foot_pitch_R", "foot_yaw_L", "foot_yaw_R")
_SCALAR = ("mouth", "blink", "effort", "smear")
_VEC = ("hand_L", "hand_R", "foot_L", "foot_R", "elbow_pole_L", "elbow_pole_R", "knee_pole_L", "knee_pole_R",
        "hand_dir_L", "hand_dir_R", "gaze")
_DISC = ("hand_shape_L", "hand_shape_R", "expr")

def blend(a, b, t):
    """Pose interpolation a->b at t in [0,1]. Targets: linear in world space (IK keeps limbs valid)."""
    r = a.copy(); t = float(t)
    r.root = a.root + (np.asarray(b.root) - a.root) * t
    for k in _ANGLE:
        va, vb = getattr(a, k), getattr(b, k)
        if k == "yaw": vb = va + ((vb - va + 180) % 360 - 180)
        setattr(r, k, va + (vb - va) * t)
    for k in _SCALAR: setattr(r, k, getattr(a, k) + (getattr(b, k) - getattr(a, k)) * t)
    for k in _VEC:
        va, vb = getattr(a, k), getattr(b, k)
        if va is None and vb is None: v = None
        elif va is None: v = None if t < 0.5 else np.asarray(vb, float)
        elif vb is None: v = np.asarray(va, float) if t < 0.5 else None
        else: v = np.asarray(va, float) + (np.asarray(vb, float) - np.asarray(va, float)) * t
        setattr(r, k, v)
    for k in _DISC: setattr(r, k, getattr(a, k) if t < 0.5 else getattr(b, k))
    r.extras = dict(a.extras if t < 0.5 else b.extras)
    return r

def mirror_pose_z(pose, z0=0.0):
    """Pose reflected about plane z=z0 (for puddle reflections: render the mirrored pose through the SAME camera)."""
    r = pose.copy()
    def m(v):
        if v is None: return None
        v = np.asarray(v, float).copy(); v[2] = 2 * z0 - v[2]; return v
    r.root = m(r.root)
    for k in ("hand_L", "hand_R", "foot_L", "foot_R", "gaze"): setattr(r, k, m(getattr(r, k)))
    for k in ("elbow_pole_L", "elbow_pole_R", "knee_pole_L", "knee_pole_R", "hand_dir_L", "hand_dir_R"):
        v = getattr(r, k)
        if v is not None: v = np.asarray(v, float).copy(); v[2] = -v[2]; setattr(r, k, v)
    r.extras["mirrored"] = True
    return r

def pose_joints_for(pose, who):
    return solve(pose, SPECS[who])
