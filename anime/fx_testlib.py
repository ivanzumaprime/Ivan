"""Test helpers for the FX department (synthetic states, placeholder background, PNG output)."""
import numpy as np, cv2, os
from . import rig
from .camera import Camera3D
from .config import W, H
from .state import FrameState, Layer
from . import layers as L
from .fx_common import Canvas

OUT = os.path.join(os.path.dirname(__file__), "build", "fx")
os.makedirs(OUT, exist_ok=True)

SHOTS = {
    "mid": lambda: Camera3D((-4, 15, 1.6), (3, 33, 1.4), 35),
    "low": lambda: Camera3D((1.0, 22.0, 0.35), (3.2, 33.0, 2.2), 28),
    "wide": lambda: Camera3D((0, -2, 1.7), (0, 40, 3.0), 24),
    "close": lambda: Camera3D((1.2, 28.0, 1.3), (3.2, 33.0, 1.25), 38),
}


def make_state(f=0, cam="mid", deku_xy=(3.2, 33.0), yaw=160, ofa=None, toga_xy=(-3.0, 36.0), **kw):
    cam = SHOTS[cam]() if isinstance(cam, str) else cam
    dp = rig.stand_pose(rig.DEKU, deku_xy[0], deku_xy[1], yaw)
    tp = rig.stand_pose(rig.TOGA, toga_xy[0], toga_xy[1], -90)
    s = FrameState(f=f, t=f / 24.0, shot=7, cam=cam, toga=tp, deku=dp,
                   light=dict(rain_density=0.8, rain_dir=np.array([0.3, 0.1, 0]), lightning=0.0))
    s.fx = list(kw.pop("fx", []))
    if ofa is not None:
        s.fx.append(dict(type="ofa", level=ofa))
    s.whip = kw.pop("whip", [])
    for k, v in kw.items():
        setattr(s, k, v)
    return s


def placeholder_bg(cam):
    """dark blue-grey gradient sky + dark ground + building silhouettes (for judging overlays)."""
    img = np.zeros((H, W, 3), np.float32)
    fwdh = cam.fwd.copy(); fwdh[2] = 0; fwdh /= np.linalg.norm(fwdh)
    hp, _ = cam.project(cam.eye + fwdh * 3000, clip=False)
    yh = int(np.clip(hp[0, 1], 0, H))
    ys = np.arange(H)[:, None, None].astype(np.float32)
    t = np.clip(ys / max(yh, 1), 0, 1)
    sky = np.array([18, 24, 44], np.float32) * (1 - t) + np.array([62, 74, 108], np.float32) * t
    t2 = np.clip((ys - yh) / max(H - yh, 1), 0, 1)
    gr = np.array([34, 40, 56], np.float32) * (1 - t2) + np.array([18, 22, 32], np.float32) * t2
    img[:] = np.where(ys < yh, sky, gr)
    rr = np.random.default_rng(5)
    x = 0
    while x < W:
        w = int(rr.uniform(80, 220)); h = int(rr.uniform(60, 330))
        img[max(0, yh - h):yh, x:x + w] = np.array([26, 32, 50]) * rr.uniform(0.6, 1.1)
        x += w + int(rr.uniform(0, 40))
    return img


def stand_in(state):
    res = []
    for who, spec, col in (("deku", rig.DEKU, (0.10, 0.2, 0.18)), ("toga", rig.TOGA, (0.35, 0.3, 0.2))):
        if not getattr(state, who + "_visible"):
            continue
        pose = getattr(state, who)
        J = rig.solve(pose, spec); cam = state.cam
        pts = {}
        for k in ("head", "neck_base", "pelvis", "shoulder_L", "shoulder_R", "elbow_L", "elbow_R", "wrist_L", "wrist_R", "hip_L", "hip_R", "knee_L", "knee_R", "ankle_L", "ankle_R"):
            px, z = cam.project(J[k][None], clip=False); pts[k] = px[0]
        z = float(cam.world_to_cam(J["pelvis"][None])[0, 2])
        c = Canvas(0, 0, W, H, 1); cr = c.cr
        cr.set_source_rgb(*col); sc = cam.pixel_scale(J["pelvis"])
        for a, b, w in (("neck_base", "pelvis", 0.34), ("shoulder_L", "elbow_L", 0.12), ("elbow_L", "wrist_L", 0.1), ("shoulder_R", "elbow_R", 0.12), ("elbow_R", "wrist_R", 0.1),
                        ("hip_L", "knee_L", 0.16), ("knee_L", "ankle_L", 0.12), ("hip_R", "knee_R", 0.16), ("knee_R", "ankle_R", 0.12), ("shoulder_L", "shoulder_R", 0.12)):
            if np.isfinite(pts[a]).all() and np.isfinite(pts[b]).all():
                cr.set_line_width(w * sc); cr.move_to(*pts[a]); cr.line_to(*pts[b]); cr.stroke()
        cr.arc(*pts["head"], 0.13 * sc, 0, 6.3); cr.fill()
        res.append(c.layer(z, who + "_standin"))
    return res


def render_frame(fxr, state, bg=None, ctx=None, extra_layers=()):
    bg = placeholder_bg(state.cam) if bg is None else bg
    out = bg.copy()
    layers = fxr.render(state, ctx)
    L.composite(out, layers + list(extra_layers) + stand_in(state))
    return np.clip(out, 0, 255).astype(np.uint8), layers


def save(img, name):
    cv2.imwrite(os.path.join(OUT, name), img[..., ::-1] if img.ndim == 3 else img)
    return os.path.join(OUT, name)


def sheet(frames, name, cols=4, scale=0.5, crop=None):
    ims = []
    for im in frames:
        if crop:
            x0, y0, x1, y1 = crop; im = im[y0:y1, x0:x1]
        ims.append(cv2.resize(im, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA))
    h, w = ims[0].shape[:2]; rows = (len(ims) + cols - 1) // cols
    S = np.zeros((rows * h, cols * w, 3), np.uint8)
    for i, im in enumerate(ims):
        S[(i // cols) * h:(i // cols + 1) * h, (i % cols) * w:(i % cols + 1) * w] = im
    return save(S, name)
