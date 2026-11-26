"""Blackwhip tendrils: organic near-black 3D curves projected with the camera, turquoise rim light on the light-facing side,
emergence growth, curling/spiral/whip-crack wave motion, frayed tips, ragged edges, anchors that bite into buildings with debris.
Pure function of (state.whip entry, f): shapes re-drawn on twos (boil)."""
import numpy as np, cv2
from .config import W, H, NEAR
from .state import Layer
from .fx_common import (hrng, Canvas, bbox_clip, bbox_union, catmull, ribbon, poly_path, WHIP, OFA, norm2, perp2, rot2, ease_out, smooth,
                        glow_from_alpha, add_layer, star_polygon)
from .fx_elec import lightning_tree, draw_tree

ORIGIN_OUT = {   # direction (character-local: x right, y fwd, z up) the tendril first leaves the body
    "back": (0.0, -0.8, 0.7), "chest": (0.0, 0.9, 0.2), "shoulder_L": (-0.8, 0.0, 0.6), "shoulder_R": (0.8, 0.0, 0.6),
    "wrist_L": (0, 0, 0), "wrist_R": (0, 0, 0)}


def origin_point(view, who_J, name):
    J = who_J
    Rc = J["R_chest"]
    if name == "back":
        return J["neck_base"] + Rc @ np.array([0.0, -0.12, -0.12]), Rc @ np.array(ORIGIN_OUT["back"])
    if name == "chest":
        return J["chest"] + Rc @ np.array([0.0, 0.1, 0.16]), Rc @ np.array(ORIGIN_OUT["chest"])
    if name in ("shoulder_L", "shoulder_R"):
        return J[name] + Rc @ np.array([0, -0.03, 0.02]), Rc @ np.array(ORIGIN_OUT[name])
    if name in ("wrist_L", "wrist_R"):
        side = name[-1]
        return J[name], norm2(J[name] - J["elbow_" + side]) if False else (J[name] - J["elbow_" + side]) / max(np.linalg.norm(J[name] - J["elbow_" + side]), 1e-6)
    return J["neck_base"], np.array([0, 0, 1.0])


def whip_curve(wh, O, out_dir, tau, level):
    """world control points -> dense world polyline for the full-length tendril (emerge applied later)."""
    T = np.asarray(wh["tip"], float)
    curl = float(wh.get("curl", 0.3)); seed = int(wh.get("seed", 1))
    r = hrng(seed, 11)
    L = float(np.linalg.norm(T - O)) + 1e-6
    d = (T - O) / L
    up = np.array([0, 0, 1.0])
    e1 = np.cross(d, up)
    if np.linalg.norm(e1) < 1e-3: e1 = np.cross(d, [1.0, 0, 0])
    e1 /= np.linalg.norm(e1); e2 = np.cross(d, e1)
    N = 9
    s = np.linspace(0, 1, N)
    em = float(wh.get("emerge", 1.0))
    A = L * (0.07 + 0.2 * curl) * (1 + 0.9 * (1 - em))                      # wobble larger while growing
    ph0 = r.uniform(0, 6.28); freq = 0.9 + 1.7 * curl + r.uniform(-0.2, 0.2); spd = 2.2 + 2.5 * curl
    phase = 2 * np.pi * (freq * s - spd * tau * 0.5) + ph0
    env = np.sin(np.pi * np.clip(s, 0, 1)) ** 0.65 * 0.75 + 0.45 * s
    env[0] = 0
    helix = 0.35 + 0.9 * curl
    off = e1[None] * (A * env * np.sin(phase))[:, None] + e2[None] * (A * env * helix * np.cos(phase * 1.0))[:, None]
    # random slow sag so tendrils never look like clean sine waves
    off += e1[None] * (r.normal(0, 0.05 * L, N) * env)[:, None] + np.array([0, 0, 1.0])[None] * (r.normal(0, 0.05 * L, N) * env)[:, None]
    P = O[None] + d[None] * (s * L)[:, None] + off
    # leave the body along out_dir
    od = np.asarray(out_dir, float)
    if np.linalg.norm(od) > 1e-6:
        od = od / np.linalg.norm(od)
        k = np.exp(-s * 7.0)
        P = P + od[None] * (k * L * 0.16)[:, None]
    P[-1] = T if (wh.get("anchor") is not None and em >= 1.0) else P[-1]
    if wh.get("anchor") is not None and em >= 1.0:
        P[-1] = np.asarray(wh["anchor"], float)
    return catmull(P, 9)


def _runs(mask):
    runs = []; i = 0; n = len(mask)
    while i < n:
        if mask[i]:
            j = i
            while j < n and mask[j]: j += 1
            if j - i >= 2: runs.append((i, j))
            i = j
        else:
            i += 1
    return runs


def render(fxr, view, f):
    s = view.s
    if not s.whip or not s.deku_visible:
        return []
    J = view.deku_j; cam = view.cam
    dz = view.char_depth("deku")
    k2 = f // 2
    tau = (f // 2 * 2) / 24.0
    lvl = 0.0
    for e in (s.fx or []):
        if e.get("type") == "ofa": lvl = max(lvl, float(e.get("level", 0)))
    # screen-space light direction (moon, from back-left-above): rim light faces it
    md = np.asarray((s.light or {}).get("moon_dir", (-0.4, -0.35, 0.85)), float)
    pc, _ = view.p1(J["chest"]); pm, _ = view.p1(J["chest"] + md * 2.0)
    Ls = norm2(pm - pc) if np.isfinite(pm).all() and np.isfinite(pc).all() else np.array([-0.4, -0.9])
    out = []
    for wi, wh in enumerate(s.whip):
        try:
            res = _one(fxr, view, f, wh, wi, J, cam, dz, tau, k2, lvl, Ls)
            if res: out += res
        except Exception:
            if view.ctx.get("fx_debug"): raise
    return out


def _one(fxr, view, f, wh, wi, J, cam, dz, tau, k2, lvl, Ls):
    em = float(np.clip(wh.get("emerge", 1.0), 0, 1))
    if em <= 0.01:
        return None
    O, out_dir = origin_point(view, J, wh.get("origin", "back"))
    P = whip_curve(wh, O, out_dir, tau, lvl)
    # growth: truncate at arclength fraction
    seg = np.linalg.norm(np.diff(P, axis=0), axis=1); cum = np.concatenate([[0], np.cumsum(seg)]); tot = cum[-1]
    g = smooth(em) if em < 1 else 1.0
    n_keep = np.searchsorted(cum, g * tot) + 1
    n_keep = int(np.clip(n_keep, 3, len(P)))
    Pk = P[:n_keep].copy()
    if n_keep < len(P):   # interpolate exact tip
        t = (g * tot - cum[n_keep - 2]) / max(seg[n_keep - 2], 1e-9)
        Pk[-1] = P[n_keep - 2] + (P[n_keep - 1] - P[n_keep - 2]) * np.clip(t, 0, 1)
    sfrac = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Pk, axis=0), axis=1))]); sfrac = sfrac / max(sfrac[-1], 1e-9)
    wm = float(wh.get("width", 0.07))
    # world width profile: root flare -> thick body -> thin ragged tip
    prof = (1 - 0.86 * sfrac ** 0.9) * (1 + 0.55 * np.exp(-sfrac * 14))
    if em < 1:
        prof *= (0.7 + 0.3 * smooth(em))
    C = cam.world_to_cam(Pk); z = C[:, 2]
    okm = z >= 0.12
    if okm.sum() < 2:
        return None
    px = np.stack([cam.cx + cam.fpx * C[:, 0] / np.maximum(z, 1e-3), cam.cy - cam.fpx * C[:, 1] / np.maximum(z, 1e-3)], 1)
    wpx = np.maximum(wm * prof * cam.fpx / np.maximum(z, 1e-3), 1.3)
    bb = None
    for a, b in _runs(okm):
        bb = bbox_union(bb, bbox_clip(px[a:b], float(wpx[a:b].max()) * 3 + 30))
    anchor = wh.get("anchor")
    apx = None
    if anchor is not None and em >= 1.0:
        apx, az = view.p1(anchor)
        if np.isfinite(apx).all():
            bb = bbox_union(bb, bbox_clip(apx[None], view.ps(anchor) * 0.8 + 30))
    if bb is None:
        return None
    cv = Canvas.from_bbox(bb, 2); cr = cv.cr
    cvr = Canvas.from_bbox(bb, 2); crr = cvr.cr         # rim canvas (for halo)
    r = hrng(fxr.seed, 601, wi, k2)
    for (a, b) in _runs(okm):
        _draw_tendril(cr, crr, px[a:b], wpx[a:b], sfrac[a:b], Ls, r, lvl, em)
    if lvl > 0.25:   # short crawling arcs on the whip
        for _ in range(1 + int(2 * lvl)):
            a0 = int(r.integers(1, max(2, len(px) - 3))); a1 = min(len(px) - 1, a0 + int(r.integers(3, 9)))
            if np.isfinite(px[a0]).all() and np.isfinite(px[a1]).all():
                tr = lightning_tree(r, px[a0], px[a1], max(1.2, wpx[a0] * 0.18), wpx[a0] * 0.7, wpx[a0] * 1.4, 0, 0.6, False)
                draw_tree(crr, tr, r, OFA, 0.95, 1.0, 0.4)
    if apx is not None and np.isfinite(apx).all():
        _anchor_bite(cr, crr, r, apx, view.ps(anchor), f, wh, Ls)
    back = wh.get("origin") == "back"
    depth = dz + 0.15 if back else dz - 0.15
    out = [Layer(depth, cv.rgba(), cv.x0, cv.y0, f"whip{wi}")]
    rim = cvr.rgba()
    out.append(Layer(depth - 0.01, rim, cvr.x0, cvr.y0, f"whip{wi}_rim"))
    g = glow_from_alpha(rim[..., 3], WHIP["edge"], gain=0.45, down=4, sigma=3.0, sigma2=10.0, mix2=0.4)
    out.append(add_layer(depth - 0.02, g, cvr.x0, cvr.y0, f"whip{wi}_glow"))
    return out


def _draw_tendril(cr, crr, pts, w, sf, Ls, r, lvl, em):
    n = len(pts)
    if n < 2:
        return
    t = np.empty_like(pts)
    t[1:-1] = pts[2:] - pts[:-2]; t[0] = pts[1] - pts[0]; t[-1] = pts[-1] - pts[-2]
    ln = np.linalg.norm(t, axis=1, keepdims=True); ln[ln < 1e-9] = 1
    t /= ln; nrm = np.stack([-t[:, 1], t[:, 0]], 1)
    # ragged outline: random width wobble + barbs (little thorns / ink flicks)
    wl = w * 0.5 * r.uniform(0.82, 1.18, n); wr = w * 0.5 * r.uniform(0.82, 1.18, n)
    Lp = pts + nrm * wl[:, None]; Rp = pts - nrm * wr[:, None]
    Lb = []; Rb = []
    for i in range(n):
        Lb.append(Lp[i]); Rb.append(Rp[i])
        if i < n - 1 and w[i] > 4 and r.random() < 0.16:
            sd = Lb if r.random() < 0.5 else Rb; sg = 1 if sd is Lb else -1
            base = pts[i] + sg * nrm[i] * w[i] * 0.5
            sd.append(base + sg * nrm[i] * w[i] * r.uniform(0.35, 0.9) + t[i] * w[i] * r.uniform(0.2, 0.9))
            sd.append(pts[i + 1] + sg * nrm[i + 1] * w[i + 1] * 0.5)
    poly = np.array(Lb + Rb[::-1])
    poly_path(cr, poly)
    cr.set_source_rgba(*WHIP["base"], 1.0); cr.fill()
    # darker inner core (shadow side offset) for volume
    sgn = np.sign(nrm @ Ls)
    sgn[sgn == 0] = 1
    off = -nrm * (sgn * w * 0.14)[:, None]
    poly_path(cr, ribbon(pts + off, w * 0.5))
    cr.set_source_rgba(*WHIP["deep"], 0.95); cr.fill()
    # rim light along the side facing the light (switches sides as the tendril twists), broken like hand-drawn ink
    side = (nrm @ Ls) > 0
    runs = _runs(side)
    for a, b in runs:
        if r.random() < 0.15: continue
        a0 = a;
        while a0 < b - 1:
            seg_len = int(r.integers(5, 16)); a1 = min(b, a0 + seg_len)
            if a1 - a0 >= 2:
                q = pts[a0:a1] + nrm[a0:a1] * (w[a0:a1] * 0.46)[:, None]
                rw = np.maximum(w[a0:a1] * 0.2, 1.4) * np.linspace(1.0, 0.5, a1 - a0)
                poly_path(crr, ribbon(q, rw), True)
                crr.set_source_rgba(*WHIP["edge"], 0.96); crr.fill()
                if lvl > 0.15 or r.random() < 0.5:    # hot core on the rim
                    poly_path(crr, ribbon(q, rw * 0.38), True); crr.set_source_rgba(*OFA["core"], 0.85); crr.fill()
            a0 = a1 + int(r.integers(0, 3))
    # opposite-side faint rim (bounce) for the thick part
    for a, b in _runs(~side)[:3]:
        if b - a >= 4 and w[a] > 8:
            q = pts[a:b] - nrm[a:b] * (w[a:b] * 0.47)[:, None]
            poly_path(crr, ribbon(q, np.maximum(w[a:b] * 0.07, 0.9)), True); crr.set_source_rgba(*WHIP["edge"], 0.35); crr.fill()
    # frayed tip: sub-strands splitting off the last part
    tip = pts[-1]; td = t[-1]
    nfray = 3 + int(r.integers(0, 4))
    base_w = max(w[-1], 1.5)
    for _ in range(nfray):
        ang = r.normal(0, 0.55); ln_ = max(w[max(0, n - 6)], 3.0) * r.uniform(2.5, 7.0)
        d = rot2(td, ang)
        pp = [tip + d * 0.0]
        cur = tip.copy(); dd = d.copy()
        for j in range(5):
            dd = rot2(dd, r.normal(0, 0.45)); cur = cur + dd * ln_ / 5; pp.append(cur.copy())
        pp = np.array(pp)
        ww = np.linspace(base_w * 1.1, 0.5, len(pp))
        poly_path(cr, ribbon(pp, ww)); cr.set_source_rgba(*WHIP["base"], 1); cr.fill()
        if r.random() < 0.6:
            qq = pp + perp2(d)[None] * ww[:, None] * 0.35
            crr.set_line_width(1.1); crr.set_source_rgba(*WHIP["edge"], 0.85); crr.move_to(*qq[0])
            for p in qq[1:]: crr.line_to(*p)
            crr.stroke()
    # little ink flicks / thorns peeling off the sides (hair-thin black lines)
    for _ in range(int(n * 0.35)):
        i = int(r.integers(0, n)); sg = 1 if r.random() < 0.5 else -1
        if w[i] < 5: continue
        p0 = pts[i] + sg * nrm[i] * w[i] * 0.45
        p1 = p0 + (sg * nrm[i] * 0.6 + t[i] * r.uniform(-0.8, 0.8)) * w[i] * r.uniform(0.5, 1.3)
        cr.set_line_width(r.uniform(1.0, 2.2)); cr.set_source_rgba(*WHIP["base"], 1); cr.move_to(*p0); cr.line_to(*p1); cr.stroke()


def _anchor_bite(cr, crr, r, ap, ps, f, wh, Ls):
    """tendril bites into masonry: dark root-star + rubble chips jumping off on twos."""
    R = ps * 0.11
    poly = star_polygon(r, ap[0], ap[1], R * 1.6, R * 0.55, 9, 0.5)
    poly_path(cr, poly); cr.set_source_rgba(*WHIP["base"], 1); cr.fill()
    for _ in range(6):
        a = r.uniform(0, 6.28); l = R * r.uniform(1.8, 3.6)
        pp = np.array([ap + np.array([np.cos(a), np.sin(a)]) * R * 0.4 * (1 + j) + r.normal(0, R * 0.12, 2) * j for j in range(5)])
        pp = ap[None] + np.stack([np.cos(a + r.normal(0, 0.15, 5).cumsum()) * np.linspace(0.3, 1, 5) * l, np.sin(a + r.normal(0, 0.15, 5).cumsum()) * np.linspace(0.3, 1, 5) * l], 1)
        poly_path(cr, ribbon(pp, np.linspace(R * 0.5, 0.7, 5))); cr.set_source_rgba(*WHIP["base"], 1); cr.fill()
    # chips
    for _ in range(7):
        a = r.uniform(-3.1, 0.3); d = R * r.uniform(1.8, 5.0); sz = R * r.uniform(0.18, 0.5)
        c = ap + np.array([np.cos(a), np.sin(a)]) * d + np.array([0, 1]) * d * 0.15
        poly = star_polygon(r, c[0], c[1], sz, sz * 0.6, 3 + int(r.integers(0, 2)), 0.2)
        poly_path(cr, poly); cr.set_source_rgba(0.42, 0.46, 0.55, 1); cr.fill_preserve()
        cr.set_source_rgba(0.07, 0.06, 0.1, 1); cr.set_line_width(1.2); cr.stroke()
    # turquoise flash dots at the bite
    for _ in range(5):
        a = r.uniform(0, 6.28); d = R * r.uniform(0.5, 2.2)
        crr.arc(ap[0] + np.cos(a) * d, ap[1] + np.sin(a) * d, r.uniform(0.9, 2.2), 0, 6.3); crr.set_source_rgba(*OFA["core"], 0.9); crr.fill()
