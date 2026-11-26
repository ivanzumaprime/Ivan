"""Rain: three depth layers of hand-drawn streaks (analytic, stateless) + ground splash rings.
Drops are pure functions of (seed, layer, drop index, frame). Air fields (shockwaves / air_distort / impacts / fast characters)
displace the streaks. Wind from state.light['rain_dir']."""
import numpy as np, cv2
from .config import W, H
from .state import Layer
from .fx_common import hash01, hrng

D = float(np.hypot(W, H))

LAYERS = [
    dict(name="rain_far", n=1500, spd=62, ln=(22, 44), th=(1,), alpha=(0.20, 0.34), blur=0.7),
    dict(name="rain_mid", n=420, spd=135, ln=(60, 120), th=(1, 2), alpha=(0.30, 0.52), blur=0.0),
    dict(name="rain_near", n=70, spd=265, ln=(190, 330), th=(2, 3), alpha=(0.35, 0.60), blur=0.0),
]
RAIN_RGB = np.array([196, 214, 240], np.float32)


class Rain:
    def __init__(self, seed):
        self.seed = seed
        self.dr = []
        for li, L in enumerate(LAYERS):
            r = hrng(seed, 101, li)
            nd = int(L["n"] * D * D / (W * H))
            self.dr.append(dict(s0=r.uniform(0, D, nd), spd=1 + 0.3 * r.uniform(-1, 1, nd), ln=r.uniform(*L["ln"], nd),
                                th=r.integers(0, len(L["th"]), nd), al=r.uniform(*L["alpha"], nd), a_salt=r.integers(0, 1 << 20, nd)))

    @staticmethod
    def fall_dir(view, wind):
        cam = view.cam
        P = cam.eye + cam.fwd * 10.0
        vel = np.array([wind[0], wind[1], wind[2] - 9.0])
        a, _ = view.proj(P); b, _ = view.proj(P + vel * 0.1)
        u = (b - a)[0]
        if not np.isfinite(u).all() or np.linalg.norm(u) < 1e-6:
            u = np.array([0.0, 1.0])
        u = u / np.linalg.norm(u)
        Cv = cam.R @ vel
        vp = None
        if abs(Cv[2]) > 0.25:
            vp = np.array([cam.cx + cam.fpx * Cv[0] / Cv[2], cam.cy - cam.fpx * Cv[1] / Cv[2]])
        return u, vp

    def wind(self, state):
        rd = np.asarray((state.light or {}).get("rain_dir", (0.25, 0.1, 0.0)), float)
        n = np.linalg.norm(rd)
        if n < 1e-6:
            return np.zeros(3)
        w = rd * 5.0 if n <= 1.5 else rd.copy()
        w[2] = 0.0
        return w

    def render(self, view, fields, f):
        state = view.s
        light = state.light or {}
        dens = float(np.clip(light.get("rain_density", 0.8), 0, 1))
        if dens <= 0.01:
            return []
        wind = self.wind(state)
        u, vp = self.fall_dir(view, wind)
        v = np.array([-u[1], u[0]])
        c = np.array([W / 2, H / 2])
        lt = float(light.get("lightning", 0.0))
        dz = []
        if state.deku_visible: dz.append(view.char_depth("deku"))
        if state.toga_visible: dz.append(view.char_depth("toga"))
        dnear = min(dz) if dz else 20.0; dfar = max(dz) if dz else 40.0
        out = []
        for li, L in enumerate(LAYERS):
            P = self.dr[li]
            nd = len(P["s0"])
            keep_n = int(nd * dens)
            idx = np.arange(keep_n)
            tot = P["s0"][:keep_n] + P["spd"][:keep_n] * L["spd"] * f
            cyc = np.floor(tot / D).astype(np.int64)
            s = (tot % D) - D / 2
            a = (hash01(idx + li * 100003, cyc + P["a_salt"][:keep_n]) - 0.5) * D
            head = c[None] + a[:, None] * v[None] + s[:, None] * u[None]
            ln = P["ln"][:keep_n]
            if vp is not None:
                dv = head - vp[None]; dn = np.linalg.norm(dv, axis=1, keepdims=True) + 1e-6
                du = dv / dn
                if np.dot(du[len(du) // 2], u) < 0: du = -du
                wgt = np.clip(1.0 - dn / 6000.0, 0, 1)
                uu = u[None] * (1 - wgt) + du * wgt
                uu /= np.linalg.norm(uu, axis=1, keepdims=True)
            else:
                uu = np.broadcast_to(u, head.shape)
            tail = head - uu * ln[:, None]
            mid = head - uu * (ln[:, None] * 0.45)
            disp_h = np.zeros_like(head); disp_t = np.zeros_like(head)
            for fl in fields:
                for arr, out_d in ((head, disp_h), (tail, disp_t)):
                    d = arr - fl["c"][None]
                    r = np.linalg.norm(d, axis=1) + 1e-6
                    prof = np.clip(1 - r / fl["R"], 0, 1) ** 1.6 * fl["k"] * fl["R"]
                    if fl.get("Rf"):
                        prof = prof + np.exp(-((r - fl["Rf"]) / (0.12 * fl["R"] + 6)) ** 2) * fl["k"] * 0.35 * fl["R"]
                    out_d += (d / r[:, None]) * prof[:, None]
                    if fl.get("push") is not None:
                        out_d += fl["push"][None] * (np.clip(1 - r / fl["R"], 0, 1) ** 1.2)[:, None] * fl["k"]
            head = head + disp_h; tail = tail + disp_t; mid = mid + (disp_h * 0.5 + disp_t * 0.5) * 1.1
            mrg = 40
            allx = np.stack([head[:, 0], tail[:, 0]], 1); ally = np.stack([head[:, 1], tail[:, 1]], 1)
            vis = (allx.max(1) > -mrg) & (allx.min(1) < W + mrg) & (ally.max(1) > -mrg) & (ally.min(1) < H + mrg)
            mask = np.zeros((H, W), np.uint8)
            SH = 3; K = 1 << SH
            for i in np.nonzero(vis)[0]:
                th = L["th"][P["th"][i]]
                al = int(P["al"][i] * 255 * (0.55 + 0.45 * dens))
                hp = (int(head[i, 0] * K), int(head[i, 1] * K)); tp = (int(tail[i, 0] * K), int(tail[i, 1] * K))
                if li == 0:
                    cv2.line(mask, tp, hp, al, th, cv2.LINE_AA, SH)
                else:
                    mp = (int(mid[i, 0] * K), int(mid[i, 1] * K))
                    cv2.line(mask, tp, mp, int(al * 0.45), th, cv2.LINE_AA, SH)
                    cv2.line(mask, mp, hp, al, th, cv2.LINE_AA, SH)
            if L["blur"] > 0:
                mask = cv2.GaussianBlur(mask, (0, 0), L["blur"])
            col = RAIN_RGB + (255 - RAIN_RGB) * min(1.0, lt * 1.4)
            gain = 1.0 + 0.9 * lt
            m = np.clip(mask.astype(np.float32) * gain, 0, 255)
            rgba = np.empty((H, W, 4), np.uint8)
            for k in range(3):
                rgba[..., k] = (m * (col[k] / 255.0)).astype(np.uint8)
            rgba[..., 3] = m.astype(np.uint8)
            if li == 0:
                dpt = dfar + 14.0
            elif li == 1:
                dpt = max(dnear - 0.6, 1.0)
            else:
                dpt = 1.6
            out.append(Layer(float(dpt), rgba, 0, 0, L["name"], "over"))
        return out


def ground_splashes(view, f, seed, dens=0.8):
    """Tiny hand-drawn ripple rings + crown ticks where drops hit the ground plane. 5-frame life, analytic from (seed, frame)."""
    cam = view.cam
    if cam.eye[2] < 0.2:
        return []
    fwdh = cam.fwd.copy(); fwdh[2] = 0
    if np.linalg.norm(fwdh) < 1e-6:
        return []
    fwdh /= np.linalg.norm(fwdh)
    hp, hz = cam.project(cam.eye + fwdh * 3000.0, clip=False)
    y_h = float(hp[0, 1]) if np.isfinite(hp[0, 1]) else 0.0
    y_min = int(np.clip(y_h + 6, 0, H - 2))
    if y_min >= H - 4:
        return []
    mask = np.zeros((H - y_min, W), np.uint8)
    cnt = 0
    ex, ey = cam.eye[0], cam.eye[1]
    right = np.array([fwdh[1], -fwdh[0]])
    for age in range(5):
        r = hrng(seed, 303, f - age)
        n = int(95 * dens)
        dist = r.uniform(1.8, 80, n)
        lat = r.uniform(-1, 1, n) * dist * 0.62
        P = np.stack([ex + fwdh[0] * dist + right[0] * lat, ey + fwdh[1] * dist + right[1] * lat, np.zeros(n)], 1)
        px, z = cam.project(P, clip=True)
        ok = np.isfinite(px).all(1) & (px[:, 0] > 0) & (px[:, 0] < W) & (px[:, 1] > y_min) & (px[:, 1] < H)
        px = px[ok]; z = z[ok]
        dd = np.linalg.norm(P[ok] - cam.eye, axis=1); fl = np.clip(cam.eye[2] / dd, 0.04, 1.0)
        rm = (0.05 + 0.07 * age) * (0.7 + 0.6 * r.random(int(ok.sum())))
        rx = rm * cam.fpx / z; ry = rx * fl
        fade = (1 - age / 5.0) ** 1.2
        for i in range(len(px)):
            x, y = px[i]; a = int(150 * fade)
            if rx[i] < 0.8:
                continue
            cv2.ellipse(mask, (int(x * 8), int((y - y_min) * 8)), (int(rx[i] * 8), max(int(ry[i] * 8), 4)), 0, 0, 360, a, 1, cv2.LINE_AA, 3)
            if age <= 1:
                for k in range(3):
                    dx = (k - 1) * rx[i] * 0.55
                    h = (1 + 0.8 * r.random()) * max(2.0, rx[i] * 1.2) * (1 - age * 0.35)
                    cv2.line(mask, (int((x + dx) * 8), int((y - y_min) * 8)), (int((x + dx * 1.4) * 8), int((y - y_min - h) * 8)), min(255, a + 40), 1, cv2.LINE_AA, 3)
            cnt += 1
    if cnt == 0:
        return []
    rgba = np.empty((mask.shape[0], W, 4), np.uint8)
    m = mask.astype(np.float32)
    for k in range(3):
        rgba[..., k] = (m * RAIN_RGB[k] / 255.0).astype(np.uint8)
    rgba[..., 3] = mask
    return [Layer(4.9e4 - 10.0, rgba, 0, y_min, "rain_splash", "over")]
