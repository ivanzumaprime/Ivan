"""One For All electricity (`ofa` / `ofa_burst` events) + generic hand-drawn lightning tree used by other modules.

Arcs are hand-drawn style: sharp kinks, variable width taper, forks, specks. Each arc keeps its drawing for 2 frames (twos); arcs are
staggered (half of them re-draw on odd frames) so something changes every frame (lightning boil). All shapes derive from
hrng(seed, event, floor((f + stagger)/2), arc index): stateless.
"""
import numpy as np, cairo
from .config import W, H
from .fx_common import (hrng, zigzag, ribbon, poly_path, Canvas, bbox_clip, bbox_union, OFA, glow_from_alpha, add_layer, perp2, rot2, norm2,
                        ease_out, smooth)
import cv2


# ------------------------------------------------------------------------------------------------ lightning tree geometry
def lightning_tree(r, p0, p1, w0, amp, seg, depth=2, taper=0.7, fork_tip=True, branch_scale=0.38):
    """returns list of (pts (N,2), widths (N,)) : main jagged path + recursive branches."""
    p0 = np.asarray(p0, float); p1 = np.asarray(p1, float)
    pts = zigzag(r, p0, p1, amp, seg)
    n = len(pts)
    t = np.linspace(0, 1, n)
    wd = w0 * (1 - taper * t) * r.uniform(0.8, 1.2, n)
    out = [(pts, wd)]
    if depth <= 0 or n < 3:
        return out
    L = float(np.linalg.norm(p1 - p0))
    nb = int(r.integers(1, 3 + depth))
    for _ in range(nb):
        j = int(r.integers(1, max(2, n - 1)))
        d = norm2(pts[min(j + 1, n - 1)] - pts[j - 1])
        sgn = 1 if r.random() < 0.5 else -1
        ang = sgn * r.uniform(0.35, 1.05)
        ln = L * r.uniform(0.18, 0.45) * branch_scale / 0.38 * (0.5 + 0.5 * (1 - t[j]))
        q = pts[j] + rot2(d, ang) * ln
        out += lightning_tree(r, pts[j], q, wd[j] * 0.62, amp * 0.7, seg * 0.8, depth - 1, 0.85, False, branch_scale)
    if fork_tip and depth >= 1:
        d = norm2(pts[-1] - pts[-3])
        for sg in (-1, 1):
            if r.random() < 0.7:
                q = pts[-1] + rot2(d, sg * r.uniform(0.3, 0.8)) * L * r.uniform(0.08, 0.2)
                out += lightning_tree(r, pts[-1], q, wd[-1] * 0.8, amp * 0.5, seg * 0.6, 0, 0.9, False)
    return out


def draw_arc(cr, pts, wd, pal=OFA, alpha=1.0, core_break=True, r=None, specks=True, level_hint=0.6):
    """Draw one jagged path as 4 nested ribbons: deep teal, edge teal, base mint, white-teal core. wd = widths (px)."""
    pts = np.asarray(pts, float)
    if len(pts) < 2:
        return
    wmax = float(np.max(wd))
    lv = float(level_hint)
    core_k = 0.22 + 0.30 * lv
    # dark teal body with bright teal rim (reference look) + white-teal core that grows with intensity
    layers = [(pal["edge"], 2.0, 1.0), (pal["deep_body"], 1.45, 1.0), (pal["base"], 0.62, 0.95), (pal["core"], core_k, 1.0)]
    if wmax < 3.2:
        layers = [(pal["edge"], 1.5, 0.95), (pal["core"], 0.6, 1.0)]
    for col, k, a in layers:
        w = np.maximum(wd * k, 0.9 if k > 1 else 0.6)
        if col is pal["core"] and core_break and r is not None and len(pts) > 5:
            # core drawn in 2-3 long dashes (energy flicker) so it feels drawn and not a uniform tube
            n = len(pts); i0 = 0
            while i0 < n - 1:
                ln = int(r.integers(3, 8)); i1 = min(n, i0 + ln)
                if r.random() < 0.82 and i1 - i0 >= 2:
                    poly_path(cr, ribbon(pts[i0:i1], w[i0:i1]))
                    cr.set_source_rgba(col[0], col[1], col[2], a * alpha); cr.fill()
                i0 = i1 - 1 if r.random() < 0.7 else i1
        else:
            poly_path(cr, ribbon(pts, w))
            cr.set_source_rgba(col[0], col[1], col[2], a * alpha); cr.fill()
    if specks and r is not None and wmax >= 2.5:
        n = int(len(pts) * 1.2)
        for _ in range(n):
            i = int(r.integers(0, len(pts)))
            o = r.normal(0, 1.6, 2) * max(wd[i], 2.0)
            rr = r.uniform(0.7, 1.6)
            cr.arc(pts[i, 0] + o[0], pts[i, 1] + o[1], rr, 0, 6.3)
            c = pal["base"] if r.random() < 0.7 else pal["core"]
            cr.set_source_rgba(c[0], c[1], c[2], 0.9 * alpha); cr.fill()


def draw_tree(cr, tree, r, pal=OFA, alpha=1.0, scale=1.0, level_hint=0.6):
    # thick parts first so thin branches stay readable
    for pts, wd in sorted(tree, key=lambda t: -float(np.max(t[1]))):
        draw_arc(cr, pts, wd * scale, pal, alpha, True, r, True, level_hint)


def sparks(cr, r, centre, n, spread, pal=OFA, alpha=1.0):
    """small bright shards / dashes around arc ends."""
    for _ in range(n):
        a = r.uniform(0, 6.28); d = abs(r.normal(0, spread)); ln = r.uniform(3, 10) * (spread / 25 + 0.5)
        p = np.asarray(centre) + np.array([np.cos(a), np.sin(a)]) * d
        q = p + np.array([np.cos(a + r.normal(0, 0.5)), np.sin(a + r.normal(0, 0.5))]) * ln
        c = pal["core"] if r.random() < 0.6 else pal["base"]
        cr.set_source_rgba(c[0], c[1], c[2], alpha * r.uniform(0.6, 1)); cr.set_line_width(r.uniform(0.9, 2.0))
        cr.move_to(*p); cr.line_to(*q); cr.stroke()


# ------------------------------------------------------------------------------------------------ OFA body arcs
BONES = [("shoulder_L", "elbow_L", "wrist_L", "hand_L"), ("shoulder_R", "elbow_R", "wrist_R", "hand_R"),
         ("neck_base", "chest", "pelvis"), ("neck_base", "head"),
         ("hip_L", "knee_L", "ankle_L", "toe_L"), ("hip_R", "knee_R", "ankle_R", "toe_R")]
BONE_W = np.array([1.7, 1.7, 0.8, 0.4, 1.3, 1.3])


def _bone_pts(J, cam, names):
    P = np.stack([J[n] for n in names]); px, z = cam.project(P, clip=False)
    return px


def _on_bone(px, s):
    """point at param s in [0,1] along polyline px (N,2)."""
    seg = np.linalg.norm(np.diff(px, axis=0), axis=1); tot = seg.sum()
    if tot < 1e-6: return px[0]
    d = s * tot; i = 0
    while i < len(seg) - 1 and d > seg[i]:
        d -= seg[i]; i += 1
    return px[i] + (px[i + 1] - px[i]) * (d / max(seg[i], 1e-9))


def _sub_bone(px, s0, s1, n=6):
    return np.stack([_on_bone(px, s) for s in np.linspace(s0, s1, n)])


def ofa_arcs(fxr, view, f, level, cvf, cvb):
    cam = view.cam; J = view.deku_j
    ps = view.ps(J["pelvis"])
    bones_px = []
    for names in BONES:
        px = _bone_pts(J, cam, names)
        bones_px.append(px)
    if not all(np.isfinite(b).all() for b in bones_px):
        return None
    centre = bones_px[2][0] * 0.5 + bones_px[2][-1] * 0.5
    n_arcs = int(round(3 + 15 * level ** 0.9))
    wnorm = BONE_W / BONE_W.sum()
    ends = []
    for i in range(n_arcs):
        k = (f + (i & 1)) // 2                      # stagger: arcs re-draw on alternating frames, each stable for 2 frames
        r = hrng(fxr.seed, 501, k, i)
        kind = r.random()
        b = int(r.choice(len(BONES), p=wnorm))
        px = bones_px[b]
        w0 = ps * r.uniform(0.022, 0.05) * (0.6 + 0.9 * level)
        amp = ps * r.uniform(0.035, 0.09) * (0.7 + 0.5 * level)
        seg = ps * r.uniform(0.045, 0.11)
        back = False
        if kind < 0.42 or level < 0.2 and kind < 0.8:             # hugging the limb
            s0 = r.uniform(0, 0.7); s1 = min(1.0, s0 + r.uniform(0.25, 0.7))
            a = _on_bone(px, s0); bpt = _on_bone(px, s1)
            off = perp2(norm2(bpt - a)) * ps * r.uniform(-0.07, 0.07)
            p0, p1 = a + off, bpt + off
            tree = lightning_tree(r, p0, p1, w0, amp, seg, depth=1 if level > 0.45 else 0, taper=0.55)
        elif kind < 0.58:                                          # cross arc to another bone
            b2 = int(r.choice(len(BONES), p=wnorm))
            p0 = _on_bone(px, r.uniform(0.1, 0.9)); p1 = _on_bone(bones_px[b2], r.uniform(0.1, 0.9))
            if np.linalg.norm(p1 - p0) < ps * 0.12:
                p1 = p0 + np.array([ps * 0.3, -ps * 0.2])
            tree = lightning_tree(r, p0, p1, w0 * 0.9, amp * 1.1, seg, depth=1, taper=0.5)
        elif kind < 0.86 or level < 0.55:                           # leaps out into the air
            p0 = _on_bone(px, r.uniform(0.2, 1.0))
            out = norm2(p0 - centre + r.normal(0, 0.55, 2))
            if r.random() < 0.35: out = rot2(out, r.normal(0, 0.9))
            ln = ps * r.uniform(0.45, 1.5) * (0.5 + 1.1 * level)
            tree = lightning_tree(r, p0, p0 + out * ln, w0 * 1.15, amp * 1.25, seg * 1.15, depth=2 if level > 0.4 else 1, taper=0.8)
            back = r.random() < 0.28
        else:                                                      # leaps down to the ground
            foot = bones_px[4 + int(r.integers(0, 2))][2]
            gp = J["ankle_L"] if r.random() < 0.5 else J["ankle_R"]
            tgt = gp + np.array([r.uniform(-1.4, 1.4), r.uniform(-1.4, 1.4), 0.0]) * (0.5 + level)
            tgt[2] = 0.0
            tp, tz = cam.project(tgt[None], clip=False)
            tp = tp[0]
            if not np.isfinite(tp).all(): continue
            p0 = _on_bone(bones_px[int(r.choice([0, 1, 2]))], r.uniform(0.3, 1.0))
            tree = lightning_tree(r, p0, tp, w0 * 1.1, amp * 1.4, seg * 1.3, depth=2, taper=0.85)
            back = r.random() < 0.4
        cv = cvb if back else cvf
        draw_tree(cv.cr, tree, r, OFA, 1.0, 1.0, level)
        tip = tree[0][0][-1]
        ends.append(tip)
        if level > 0.3 and r.random() < 0.7:
            sparks(cv.cr, r, tip, int(2 + 6 * level), ps * 0.12)
    return ends


def _estimate_bbox(view, level, extra=0.0):
    J = view.deku_j; cam = view.cam
    names = ["head", "neck_base", "pelvis", "hand_L", "hand_R", "toe_L", "toe_R", "knee_L", "knee_R", "elbow_L", "elbow_R"]
    px, z = cam.project(np.stack([J[n] for n in names]), clip=False)
    ps = view.ps(J["pelvis"])
    m = ps * (0.5 + 1.3 * level) + extra + 20
    return bbox_clip(px, m)


def render(fxr, view, f):
    s = view.s
    lv = 0.0; bursts = []
    for e in (s.fx or []):
        t = e.get("type")
        if t == "ofa":
            lv = max(lv, float(e.get("level", 0.5)))
        elif t == "ofa_burst":
            age = f - int(e["t0"]); dur = max(1, int(e.get("dur", 8)))
            if 0 <= age < dur:
                bursts.append((e, age, dur))
    out = []
    if not s.deku_visible and not bursts:
        return out
    dz = view.char_depth("deku")
    if lv > 0.02 and s.deku_visible:
        bb = _estimate_bbox(view, lv)
        if bb is not None:
            cvf = Canvas.from_bbox(bb, 2); cvb = Canvas.from_bbox(bb, 2)
            ends = ofa_arcs(fxr, view, f, lv, cvf, cvb)
            if ends is not None:
                front = cvf.rgba(); back = cvb.rgba()
                from .state import Layer
                out.append(Layer(dz - 0.25, front, cvf.x0, cvf.y0, "ofa_front"))
                if back[..., 3].max() > 0:
                    out.append(Layer(dz + 0.3, back, cvb.x0, cvb.y0, "ofa_back"))
                # soft additive halo under the hand-drawn arcs + body skeleton glow
                a = np.maximum(front[..., 3], back[..., 3])
                a = np.maximum(a, _body_halo(view, bb, lv))
                g = glow_from_alpha(a, OFA["base"], gain=0.5 + 0.35 * lv, down=4, sigma=3.5, sigma2=14.0, mix2=0.45)
                out.append(add_layer(dz - 0.3, g, bb[0], bb[1], "ofa_glow"))
    for e, age, dur in bursts:
        out += _burst(fxr, view, f, e, age, dur)
    return out


def _body_halo(view, bb, lv):
    J = view.deku_j; cam = view.cam
    x0, y0, x1, y1 = bb
    m = np.zeros((y1 - y0, x1 - x0), np.uint8)
    ps = view.ps(J["pelvis"])
    for names in BONES:
        px = _bone_pts(J, cam, names)
        for a, b in zip(px[:-1], px[1:]):
            if np.isfinite(a).all() and np.isfinite(b).all():
                cv2.line(m, (int(a[0] - x0), int(a[1] - y0)), (int(b[0] - x0), int(b[1] - y0)), int(14 + 26 * lv), max(1, int(ps * 0.2)), cv2.LINE_AA)
    return m


# ------------------------------------------------------------------------------------------------ OFA burst (energy tearing across composition)
def _burst(fxr, view, f, e, age, dur):
    from .state import Layer
    st = float(e.get("strength", 0.8)); u = age / dur
    env = (1 - u) ** 0.5 * (0.45 + 0.55 * st)
    J = view.deku_j; cam = view.cam
    ctr3 = (J["chest"] + J["neck_base"]) * 0.5
    c, z = view.p1(ctr3)
    if not np.isfinite(c).all():
        c = np.array([W / 2, H / 2])
    cvx = Canvas(0, 0, W, H, 1); cr = cvx.cr
    r = hrng(fxr.seed, 777, int(e["t0"]), age)        # on ones: new drawing every frame
    nb = int(5 + 7 * st * env)
    Dg = np.hypot(W, H)
    for i in range(nb):
        ang = r.uniform(0, 6.28)
        if r.random() < 0.55: ang = r.choice([0.0, 3.14, -0.9, 2.2]) + r.normal(0, 0.55)   # biased to cross the composition horizontally
        ln = Dg * r.uniform(0.35, 1.05) * (0.55 + 0.6 * env)
        p0 = c + np.array([np.cos(ang), np.sin(ang)]) * r.uniform(0, 40)
        p1 = c + np.array([np.cos(ang), np.sin(ang)]) * ln
        w0 = r.uniform(7, 24) * (0.5 + 0.9 * env) * (1.0 if i > 1 else 1.6)
        tree = lightning_tree(r, p0, p1, w0, r.uniform(26, 70), r.uniform(45, 110), depth=3, taper=0.92)
        draw_tree(cr, tree, r, OFA, 1.0, 1.0, 1.0)
    # jagged energy crown (spiky teal flame star) around the chest
    from .fx_common import star_polygon
    R = view.ps(ctr3) * (0.5 + 0.9 * env)
    star = star_polygon(r, c[0], c[1], R * 1.4, R * 0.35, 18, 0.55)
    poly_path(cr, star); cr.set_source_rgba(*OFA["deep"], 0.85); cr.fill()
    star2 = star_polygon(r, c[0], c[1], R * 1.0, R * 0.3, 14, 0.5)
    poly_path(cr, star2); cr.set_source_rgba(*OFA["base"], 1); cr.fill()
    star3 = star_polygon(r, c[0], c[1], R * 0.55, R * 0.2, 11, 0.45)
    poly_path(cr, star3); cr.set_source_rgba(*OFA["core"], 1); cr.fill()
    sparks(cr, r, c, int(40 * env), R * 1.6)
    rgba = cvx.rgba()
    out = [Layer(max(view.char_depth("deku") - 0.35, 0.3), rgba, 0, 0, "ofa_burst")]
    g = glow_from_alpha(rgba[..., 3], OFA["base"], gain=1.2 * env + 0.2, down=4, sigma=5, sigma2=22, mix2=0.55)
    out.append(add_layer(max(view.char_depth("deku") - 0.35, 0.3), g, 0, 0, "ofa_burst_glow"))
    # teal wash flash on the first frames
    if age < 3:
        wash = np.zeros((H, W, 4), np.uint8)
        wash[..., 0] = int(OFA["base"][0] * 255 * 0.35 * (1 - age / 3)); wash[..., 1] = int(OFA["base"][1] * 255 * 0.35 * (1 - age / 3)); wash[..., 2] = int(OFA["base"][2] * 255 * 0.35 * (1 - age / 3))
        wash[..., 3] = wash[..., 0]
        out.append(add_layer(0.3, wash, 0, 0, "ofa_burst_wash"))
    return out
