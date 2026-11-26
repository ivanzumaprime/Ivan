"""Toga secondary motion: one big deterministic verlet system (hair chains, buns, tie, cardigan hem, sleeves,
skirt hem ring, canister).  Rest targets are rebuilt from the solved rig every frame; particles lag / swing around
them in WORLD space (gravity, wind = state.light['rain_dir'], impacts from state.fx).  Cheap: ~M=150 particles."""
import math
import numpy as np
from .. import rig
from ..rig import TOGA, solve

HR = TOGA.head_r
NSK = 16                      # skirt hem particles
NHEM = 8                      # cardigan hem particles
BANG_AZ = [-60, -40, -20, 0, 20, 40, 60]
SIDE_SPEC = []                # filled below (side locks)
NBACK = 6

WAIST_R = (0.112, 0.086, 0.055)       # skirt waist ring rx, ry, z (pelvis frame)
HEM_R = (0.225, 0.20, -0.195)         # skirt hem ring (standing) rx, ry, z
CARD_HEM = (0.138, 0.108, -0.045)


def hsph(az, el, k=1.0, dz=0.0, dy=0.0):
    a, e = math.radians(az), math.radians(el)
    return HR * k * np.array([math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e)]) + np.array([0, dy, dz])


# ------------------------------------------------------------------------------------------------ layout
class Layout:
    pass


def _build():
    L = Layout()
    loc, frm, pin, par, kS, gS, dr, wd = [], [], [], [], [], [], [], []
    names = {}

    def add(l, f, p=False, parent=-1, k=60.0, g=0.5, d=0.92, w=1.0):
        loc.append(np.asarray(l, float)); frm.append(f); pin.append(p); par.append(parent)
        kS.append(k); gS.append(g); dr.append(d); wd.append(w)
        return len(loc) - 1

    HEAD, CHEST, PELV, ABS = 0, 1, 2, 3
    # buns -----------------------------------------------------------
    L.bun = []
    for s in (-1, 1):
        L.bun.append(add([s * 0.066, -0.020, 0.114], HEAD, k=140, g=0.15, d=0.9))
    # bun wisps (4 per bun, chain of 4: root pinned to bun)
    L.wisps = []
    wdirs = [((0.55, 0.05, 0.85), 0.085, (0.4, 0.0, 0.0)), ((0.95, 0.15, 0.25), 0.07, (0.0, 0.0, -0.25)),
             ((0.25, 0.75, 0.6), 0.06, (0.3, 0.0, 0.0)), ((0.3, -0.8, 0.5), 0.075, (0.0, 0.2, 0.0))]
    for bi, s in enumerate((-1, 1)):
        for (d, ln, curl) in wdirs:
            d = np.array([s * d[0], d[1], d[2]], float); d /= np.linalg.norm(d)
            c = np.array([s * curl[0], curl[1], curl[2]])
            root = np.array([s * 0.066, -0.020, 0.114]) + d * 0.040
            ids = []
            for j in range(4):
                t = j / 3.0
                pos = root + d * ln * t + c * ln * t * t
                ids.append(add(pos, HEAD, p=(j == 0), parent=(L.bun[bi] if j == 0 else -1),
                               k=[0, 55, 38, 26][j], g=[0, 0.5, 0.7, 0.8][j], d=0.9, w=1.4))
            L.wisps.append(ids)
    # bangs ----------------------------------------------------------
    L.bangs = []
    for az in BANG_AZ:
        ids = []
        for j, (el, k) in enumerate(zip([46, 33, 20, 9.0], [1.06, 1.095, 1.125, 1.15])):
            ids.append(add(hsph(az * (1.0 + 0.04 * j), el, k), HEAD, p=(j == 0), k=[0, 260, 150, 90][j], g=0.25, d=0.9, w=0.8))
        L.bangs.append(ids)
    # side locks -----------------------------------------------------
    L.side = []
    for s in (-1, 1):
        for az, lens in ((72, 1.0), (88, 1.25)):
            pts = [hsph(s * az, 34, 1.09), hsph(s * (az + 3), 8, 1.12), hsph(s * (az + 2), -18, 1.15, dz=-0.012),
                   hsph(s * (az - 2), -34, 1.16, dz=-0.045 * lens - 0.02, dy=0.0)]
            ids = []
            for j, q in enumerate(pts):
                ids.append(add(q, HEAD, p=(j == 0), k=[0, 120, 70, 45][j], g=[0, 0.5, 0.8, 1.0][j], d=0.9, w=1.3))
            L.side.append(ids)
    # back tufts -----------------------------------------------------
    L.back = []
    for i, az in enumerate([-70, -45, -15, 15, 45, 70]):
        a = 180 + az
        pts = [hsph(a, 30, 1.07), hsph(a, 6, 1.09), hsph(a, -24, 1.10, dz=-0.01), hsph(a, -50, 1.09, dz=-0.045 - 0.01 * (i % 2))]
        ids = []
        for j, q in enumerate(pts):
            ids.append(add(q, HEAD, p=(j == 0), k=[0, 150, 80, 50][j], g=[0, 0.5, 0.8, 1.0][j], d=0.9, w=1.2))
        L.back.append(ids)
    # tie ------------------------------------------------------------
    L.tie = []
    for j, (z, y) in enumerate([(-0.030, 0.092), (-0.075, 0.096), (-0.108, 0.098), (-0.142, 0.098)]):
        L.tie.append(add([0, y, z], CHEST, p=(j == 0), k=[0, 90, 55, 35][j], g=[0, 0.6, 0.9, 1.0][j], d=0.9, w=1.0))
    # cardigan hem ring ----------------------------------------------
    L.hem = []
    for i in range(NHEM):
        a = 2 * math.pi * i / NHEM
        L.hem.append(add([CARD_HEM[0] * math.sin(a), CARD_HEM[1] * math.cos(a), CARD_HEM[2]], PELV, k=95, g=0.5, d=0.9, w=1.0))
    # sleeve belly L/R (rest set manually) ------------------------------
    L.sleeve = [add([0, 0, 0], ABS, k=90, g=0.6, d=0.88, w=1.0) for _ in range(2)]
    # canister tip ------------------------------------------------------
    L.canister = add([0.045, -0.118, 0.18], CHEST, k=220, g=0.2, d=0.9, w=0.3)
    # skirt hem ---------------------------------------------------------
    L.skirt = []
    for i in range(NSK):
        a = 2 * math.pi * i / NSK
        L.skirt.append(add([HEM_R[0] * math.sin(a), HEM_R[1] * math.cos(a), HEM_R[2]], PELV, k=26, g=1.0, d=0.93, w=1.3))
    L.loc = np.array(loc); L.frm = np.array(frm); L.pin = np.array(pin); L.par = np.array(par)
    L.kS = np.array(kS); L.gS = np.array(gS); L.dr = np.array(dr); L.wd = np.array(wd)
    L.M = len(loc)
    # distance constraints
    cons = []
    for ch in L.wisps + L.bangs + L.side + L.back:
        for a, b in zip(ch[:-1], ch[1:]):
            cons.append((a, b))
    for a, b in zip(L.tie[:-1], L.tie[1:]):
        cons.append((a, b))
    L.cons = np.array(cons)
    L.hair_ids = np.array([i for ch in L.wisps + L.bangs + L.side + L.back for i in ch])
    return L


LAY = _build()
WAIST_ANG = np.array([2 * math.pi * i / NSK for i in range(NSK)])
SK_DIR = np.stack([np.sin(WAIST_ANG), np.cos(WAIST_ANG), np.zeros(NSK)], 1)       # pelvis-frame horizontal dirs
WAIST_LOC = np.stack([WAIST_R[0] * np.sin(WAIST_ANG), WAIST_R[1] * np.cos(WAIST_ANG), np.full(NSK, WAIST_R[2])], 1)
HEM_LOC = np.stack([HEM_R[0] * np.sin(WAIST_ANG), HEM_R[1] * np.cos(WAIST_ANG), np.full(NSK, HEM_R[2])], 1)


def _unit(v):
    n = np.linalg.norm(v)
    return v / n if n > 1e-9 else v


def skirt_rest(J, extras=None):
    """rest hem positions (NSK,3) and waist anchors (NSK,3) from the solved joints (drapes over lifted thighs)."""
    Rp = J["R_pelvis"]; pel = J["pelvis"]
    waist = pel + WAIST_LOC @ Rp.T
    hem = pel + HEM_LOC @ Rp.T
    dh = SK_DIR @ Rp.T
    for side in ("L", "R"):
        hip, kn = J["hip_" + side], J["knee_" + side]
        td = _unit(kn - hip)
        ang = math.degrees(math.acos(np.clip(-td[2], -1, 1)))
        lift = np.clip((ang - 18.0) / 50.0, 0, 1)
        if lift <= 0:
            continue
        hd = np.array([td[0], td[1], 0.0]); hd = _unit(hd) if np.linalg.norm(hd) > 1e-6 else hd
        w = np.clip(dh @ hd, 0, 1) ** 1.1 * lift
        # drape target: along the thigh from the waist, sitting on its upper surface
        up = np.array([0, 0, 1.0])
        tgt = waist + td * 0.215 + up * 0.075 + dh * 0.02
        hem = hem + (tgt - hem) * w[:, None]
    # collision with the thighs
    for side in ("L", "R"):
        hip, kn = J["hip_" + side], J["knee_" + side]
        hem = _collide_capsule(hem, hip, kn, 0.088)
    hem[:, 2] = np.maximum(hem[:, 2], 0.03)
    return hem, waist


def _collide_capsule(P, a, b, r):
    ab = b - a
    t = np.clip(((P - a) @ ab) / max(ab @ ab, 1e-9), 0, 1)
    c = a + t[:, None] * ab
    d = P - c
    n = np.linalg.norm(d, axis=1)
    push = n < r
    if push.any():
        dirn = d[push] / np.maximum(n[push], 1e-6)[:, None]
        # degenerate: push up
        bad = n[push] < 1e-5
        if bad.any():
            dirn[bad] = np.array([0, 0, 1.0])
        P = P.copy()
        P[push] = c[push] + dirn * r
    return P


def rest_positions(J, pose=None):
    """(M,3) world rest positions for every particle + (waist anchors)"""
    L = LAY
    R = np.zeros((L.M, 3))
    org = {0: J["head"], 1: J["neck_base"], 2: J["pelvis"]}
    mats = {0: J["R_head"], 1: J["R_chest"], 2: J["R_pelvis"]}
    for f in (0, 1, 2):
        m = L.frm == f
        R[m] = org[f] + L.loc[m] @ mats[f].T
    # sleeve belly rest: mid forearm slightly lower (cloth hangs)
    for i, side in enumerate(("L", "R")):
        mid = (J["elbow_" + side] + J["wrist_" + side]) * 0.5
        R[L.sleeve[i]] = mid + np.array([0, 0, -0.018])
    hem, waist = skirt_rest(J)
    R[L.skirt] = hem
    return R, waist


def _step_all(L, X, Xp, Rcur, waist, J, wind, dt, hs_c, hs_r, legs):
    g = np.array([0, 0, -9.8])
    acc = (Rcur - X) * L.kS[:, None] + g[None] * L.gS[:, None] + wind[None] * L.wd[:, None]
    Xn = X + (X - Xp) * L.dr[:, None] + acc * (dt * dt)
    # pins
    pin = L.pin
    if pin.any():
        pr = L.par
        noparent = pin & (pr < 0)
        Xn[noparent] = Rcur[noparent]
        withp = pin & (pr >= 0)
        if withp.any():
            Xn[withp] = Xn[pr[withp]] + (Rcur[withp] - Rcur[pr[withp]])
    # constraints (chains)
    c = L.cons
    for _ in range(3):
        a, b = c[:, 0], c[:, 1]
        d = Xn[b] - Xn[a]
        ln = np.linalg.norm(d, axis=1, keepdims=True)
        rl = np.linalg.norm(Rcur[b] - Rcur[a], axis=1, keepdims=True)
        corr = d * (1.0 - rl / np.maximum(ln, 1e-9)) * 0.5
        mov_a = ~pin[a]
        mov_b = ~pin[b]
        wa = np.where(mov_a, np.where(mov_b, 1.0, 0.0), 0.0)[:, None]
        # a pinned -> move only b fully
        Xn[b] -= np.where(mov_b[:, None], np.where(mov_a[:, None], corr, corr * 2), 0)
        Xn[a] += np.where(mov_a[:, None], np.where(mov_b[:, None], corr, corr * 2), 0)
    # head collision for hair
    hid = L.hair_ids
    d = Xn[hid] - hs_c
    n = np.linalg.norm(d, axis=1)
    inside = n < hs_r
    if inside.any():
        Xn[hid[inside]] = hs_c + d[inside] / np.maximum(n[inside], 1e-6)[:, None] * hs_r
    # skirt: inextensible to waist anchor + neighbour spacing + thigh collision
    sk = np.array(L.skirt)
    P = Xn[sk]
    slant = np.linalg.norm(HEM_LOC - WAIST_LOC, axis=1)
    d = P - waist
    ln = np.linalg.norm(d, axis=1)
    over = ln > slant * 1.04
    P = np.where(over[:, None], waist + d / np.maximum(ln, 1e-9)[:, None] * (slant * 1.04)[:, None], P)
    under = ln < slant * 0.55
    P = np.where(under[:, None], waist + d / np.maximum(ln, 1e-9)[:, None] * (slant * 0.55)[:, None], P)
    for (a, b, r) in legs:
        P = _collide_capsule(P, a, b, r)
    P[:, 2] = np.maximum(P[:, 2], 0.03)
    Xn[sk] = P
    return Xn


def precompute(states, verbose=False):
    """per-frame secondary-motion dicts.  Deterministic.  Uses state.toga poses only (+ light/fx)."""
    L = LAY
    n = len(states)
    Js, Rs, Ws = [], [], []
    for s in states:
        J = solve(s.toga, TOGA)
        Js.append(J)
        R, W = rest_positions(J, s.toga)
        Rs.append(R); Ws.append(W)
    out = []
    X = Rs[0].copy()
    Xp = X.copy()
    sub = 2
    dt = 1.0 / (24.0 * sub)
    keys = ("root", "head", "elbow_L", "elbow_R", "wrist_L", "wrist_R", "hand_L", "hand_R", "knee_L", "knee_R", "ankle_L", "ankle_R", "toe_L", "toe_R", "neck_base")
    jk = []
    for J in Js:
        jk.append(np.array([J["pelvis"] if k == "root" else J[k] for k in keys], np.float32))
    # settle a little so the first frame is at rest under gravity
    for it in range(40):
        legs = [(Js[0]["hip_" + s_], Js[0]["knee_" + s_], 0.088) for s_ in ("L", "R")]
        X2 = _step_all(L, X, Xp, Rs[0], Ws[0], Js[0], np.zeros(3), dt, Js[0]["head"], HR * 1.04, legs)
        Xp, X = X, X2
    for f in range(n):
        s = states[f]
        J = Js[f]
        Rprev = Rs[max(f - 1, 0)]
        wd_ = np.asarray(s.light.get("rain_dir", (0, 0, 0)), float) if s.light else np.zeros(3)
        wind = np.array([wd_[0], wd_[1], 0.0]) * 1.6 if np.linalg.norm(wd_) > 0 else np.zeros(3)
        # impacts near toga
        imp = None
        for e in (s.fx or []):
            if isinstance(e, dict) and e.get("type") in ("impact", "shockwave", "air_distort") and int(e.get("t0", -1)) == f:
                pos = np.asarray(e.get("pos", (0, 0, 0)), float)
                d = J["pelvis"] - pos
                dist = np.linalg.norm(d)
                if dist < 3.0:
                    imp = (d / max(dist, 1e-6), float(e.get("strength", 0.5)) * (1.0 - dist / 3.0))
        for k in range(sub):
            t = (k + 1) / sub
            Rc = Rprev + (Rs[f] - Rprev) * t
            Wc = Ws[max(f - 1, 0)] + (Ws[f] - Ws[max(f - 1, 0)]) * t
            Jprev = Js[max(f - 1, 0)]
            hc = Jprev["head"] + (J["head"] - Jprev["head"]) * t
            legs = [(J["hip_" + s_], J["knee_" + s_], 0.088) for s_ in ("L", "R")]
            if imp is not None and k == 0:
                Xp = Xp - imp[0][None] * (0.45 * imp[1]) * dt * L.wd[:, None] * (~L.pin[:, None])
            X2 = _step_all(L, X, Xp, Rc, Wc, J, wind, dt, hc, HR * 1.04, legs)
            Xp, X = X, X2
        prv = jk[max(f - 1, 0)]
        nxt = jk[min(f + 1, n - 1)]
        out.append(dict(p=X.astype(np.float32).copy(), jp=prv, jn=nxt, f=f))
    return out


def static_sec(pose, J=None):
    """settled secondary state for a single pose (model sheets, render_pose)."""
    L = LAY
    if J is None:
        J = solve(pose, TOGA)
    R, W = rest_positions(J, pose)
    X = R.copy(); Xp = X.copy()
    dt = 1.0 / 48.0
    legs = [(J["hip_" + s_], J["knee_" + s_], 0.088) for s_ in ("L", "R")]
    for it in range(40):
        X2 = _step_all(L, X, Xp, R, W, J, np.zeros(3), dt, J["head"], HR * 1.04, legs)
        Xp, X = X, X2
    return dict(p=X.astype(np.float32), jp=None, jn=None, f=-1)
