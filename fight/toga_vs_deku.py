#!/usr/bin/env python3
"""
TOGA vs DEKU  —  un combat entièrement codé (PIL + numpy), rendu en MP4 via ffmpeg.

 * Personnages articulés (cinématique directe), poses clés + interpolation
 * Chorégraphie = pistes de keyframes (temps "de jeu") + événements (coups, FX, texte)
 * Hit-stop, ralenti, tremblement caméra, impact-frames, éclairs verts (Full Cowl)
 * HUD façon jeu de combat avec les portraits issus des images fournies
 * Bande-son synthétisée (musique, impacts, éclairs) mixée dans le MP4

Usage :  python3 toga_vs_deku.py [--preview T1,T2,...] [--out fichier.mp4]
"""
import math, random, subprocess, sys, os, wave, argparse
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops

HERE = os.path.dirname(os.path.abspath(__file__))
W, H, SS, FPS = 1280, 720, 2, 30
GROUND = 610
FONT_COMIC = "/usr/share/fonts/truetype/freefont/FreeSansBoldOblique.ttf"
FONT_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"


def font(path, size):
    try:
        return ImageFont.truetype(path, int(size))
    except Exception:
        return ImageFont.load_default()


def lerp(a, b, u):
    return a + (b - a) * u


EASE = {
    "lin": lambda u: u,
    "smooth": lambda u: u * u * (3 - 2 * u),
    "out": lambda u: 1 - (1 - u) ** 3,
    "in": lambda u: u ** 3,
    "snap": lambda u: 1 - (1 - u) ** 5,
}

# ─────────────────────────────────────────────────────────────────────────────
#  POSES  (angles en degrés, 0 = vers le bas, + = vers l'avant/le haut)
# ─────────────────────────────────────────────────────────────────────────────
BASE = dict(rot=0, torso=0, head=0, fa_s=20, fa_e=70, ba_s=10, ba_e=60,
            fl_h=15, fl_k=25, bl_h=-15, bl_k=20)


def P(**k):
    d = dict(BASE)
    d.update(k)
    return d


POSES = {
    "idle":  P(torso=6, fa_s=40, fa_e=90, ba_s=25, ba_e=100, fl_h=24, fl_k=34, bl_h=-20, bl_k=26),
    "idle2": P(torso=9, fa_s=46, fa_e=96, ba_s=30, ba_e=104, fl_h=30, fl_k=42, bl_h=-24, bl_k=34),
    "guard": P(torso=14, head=-4, fa_s=58, fa_e=112, ba_s=36, ba_e=116, fl_h=30, fl_k=42, bl_h=-22, bl_k=30),
    "swat":  P(torso=22, fa_s=95, fa_e=40, ba_s=40, ba_e=110, fl_h=34, fl_k=40, bl_h=-26, bl_k=30),
    "taunt": P(torso=-8, head=14, fa_s=60, fa_e=125, ba_s=-10, ba_e=30, fl_h=10, fl_k=12, bl_h=-12, bl_k=10),
    "run1":  P(torso=28, fa_s=75, fa_e=80, ba_s=-55, ba_e=45, fl_h=58, fl_k=12, bl_h=-48, bl_k=75),
    "run2":  P(torso=28, fa_s=-50, fa_e=45, ba_s=75, ba_e=80, fl_h=-32, fl_k=78, bl_h=52, bl_k=12),
    "slash_wind": P(torso=16, fa_s=-70, fa_e=50, ba_s=20, ba_e=80, fl_h=38, fl_k=34, bl_h=-36, bl_k=26),
    "slash": P(torso=34, head=6, fa_s=112, fa_e=10, ba_s=-35, ba_e=40, fl_h=56, fl_k=16, bl_h=-32, bl_k=10),
    "slash_hi": P(torso=24, fa_s=158, fa_e=15, ba_s=-20, ba_e=60, fl_h=44, fl_k=20, bl_h=-28, bl_k=16),
    "dive":  P(torso=52, head=8, fa_s=125, fa_e=8, ba_s=-30, ba_e=40, fl_h=-30, fl_k=40, bl_h=-55, bl_k=30),
    "punch_wind": P(torso=2, fa_s=-45, fa_e=115, ba_s=60, ba_e=70, fl_h=30, fl_k=40, bl_h=-28, bl_k=32),
    "punch": P(torso=32, head=6, fa_s=92, fa_e=4, ba_s=15, ba_e=125, fl_h=52, fl_k=18, bl_h=-38, bl_k=12),
    "smash_wind": P(torso=-14, head=-4, fa_s=-105, fa_e=55, ba_s=68, ba_e=40, fl_h=36, fl_k=44, bl_h=-34, bl_k=40),
    "smash": P(torso=46, head=10, fa_s=95, fa_e=0, ba_s=-45, ba_e=40, fl_h=64, fl_k=20, bl_h=-52, bl_k=6),
    "kick_wind": P(torso=-6, fa_s=30, fa_e=100, ba_s=22, ba_e=100, fl_h=62, fl_k=105, bl_h=-4, bl_k=8),
    "kick":  P(torso=-24, head=2, fa_s=25, fa_e=90, ba_s=-35, ba_e=30, fl_h=92, fl_k=6, bl_h=-6, bl_k=2),
    "upper_wind": P(torso=24, fa_s=-30, fa_e=60, ba_s=40, ba_e=110, fl_h=40, fl_k=70, bl_h=-30, bl_k=50),
    "upper": P(torso=-14, head=-10, fa_s=172, fa_e=6, ba_s=30, ba_e=100, fl_h=26, fl_k=22, bl_h=-34, bl_k=8),
    "duck":  P(torso=26, head=2, fa_s=50, fa_e=90, ba_s=34, ba_e=96, fl_h=70, fl_k=118, bl_h=-50, bl_k=100),
    "hit":   P(torso=-20, head=-16, fa_s=-25, fa_e=40, ba_s=-45, ba_e=30, fl_h=6, fl_k=16, bl_h=-26, bl_k=10),
    "hit2":  P(torso=-34, head=-24, fa_s=-40, fa_e=30, ba_s=-60, ba_e=20, fl_h=2, fl_k=10, bl_h=-30, bl_k=6),
    "tuck":  P(torso=14, fa_s=62, fa_e=120, ba_s=42, ba_e=120, fl_h=82, fl_k=112, bl_h=62, bl_k=102),
    "throw_wind": P(torso=10, fa_s=-65, fa_e=45, ba_s=30, ba_e=100, fl_h=34, fl_k=34, bl_h=-30, bl_k=26),
    "throw": P(torso=26, fa_s=88, fa_e=4, ba_s=-20, ba_e=70, fl_h=48, fl_k=18, bl_h=-34, bl_k=12),
    "knocked": P(torso=-30, head=-20, fa_s=140, fa_e=14, ba_s=118, ba_e=12, fl_h=42, fl_k=22, bl_h=-44, bl_k=12),
    "down":  P(rot=-90, torso=0, head=-6, fa_s=28, fa_e=12, ba_s=8, ba_e=14, fl_h=12, fl_k=8, bl_h=-4, bl_k=6),
    "getup": P(torso=50, head=8, fa_s=70, fa_e=40, ba_s=30, ba_e=60, fl_h=90, fl_k=120, bl_h=-38, bl_k=96),
    "charge": P(torso=12, head=-6, fa_s=14, fa_e=62, ba_s=10, ba_e=64, fl_h=44, fl_k=54, bl_h=-46, bl_k=52),
    "victory": P(torso=-6, head=-8, fa_s=172, fa_e=8, ba_s=22, ba_e=96, fl_h=20, fl_k=24, bl_h=-20, bl_k=22),
}


def resolve(p):
    if isinstance(p, str):
        return dict(POSES[p])
    name, over = p
    d = dict(POSES[name])
    d.update(over)
    return d


def K(t, x, pose, air=0.0, ease="smooth"):
    return dict(t=t, x=x, pose=resolve(pose), air=air, ease=ease)


def run(t0, t1, x0, x1, step=0.11):
    ks, n = [], max(2, int((t1 - t0) / step))
    for i in range(n + 1):
        u = i / n
        ks.append(K(lerp(t0, t1, u), lerp(x0, x1, u), "run1" if i % 2 == 0 else "run2", ease="lin"))
    return ks


def sample(track, t):
    if t <= track[0]["t"]:
        k = track[0]
        return k["x"], k["air"], k["pose"]
    if t >= track[-1]["t"]:
        k = track[-1]
        return k["x"], k["air"], k["pose"]
    for i in range(len(track) - 1):
        a, b = track[i], track[i + 1]
        if a["t"] <= t < b["t"]:
            u = EASE[b["ease"]]((t - a["t"]) / max(1e-6, b["t"] - a["t"]))
            pose = {k: lerp(a["pose"][k], b["pose"][k], u) for k in a["pose"]}
            return lerp(a["x"], b["x"], u), lerp(a["air"], b["air"], u), pose
    k = track[-1]
    return k["x"], k["air"], k["pose"]


# ─────────────────────────────────────────────────────────────────────────────
#  CHORÉGRAPHIE  (temps de jeu en secondes)
# ─────────────────────────────────────────────────────────────────────────────
T_START = 2.4  # le combat commence (après l'écran de présentation)

TOGA = [
    K(0, 330, "idle"), K(.6, 330, "idle2"), K(1.2, 330, "idle"), K(1.8, 330, "idle2"), K(2.4, 330, "idle"),
    K(2.85, 326, "slash_wind"),
    *run(2.95, 3.40, 326, 690),
    K(3.47, 700, "slash", ease="snap"),
    K(3.68, 694, "slash_wind"),
    K(3.80, 700, "slash_hi", ease="snap"),
    K(4.02, 668, "duck", ease="out"),
    K(4.30, 668, "duck"),
    # salto arrière
    K(4.42, 640, ("tuck", {"rot": -60}), air=80, ease="out"),
    K(4.66, 480, ("tuck", {"rot": -210}), air=150, ease="out"),
    K(4.94, 330, ("tuck", {"rot": -360}), air=0, ease="in"),
    K(4.95, 330, "throw_wind", ease="lin"),
    K(5.05, 330, "throw_wind"),
    K(5.12, 330, "throw", ease="snap"), K(5.20, 330, "throw_wind"),
    K(5.27, 330, "throw", ease="snap"), K(5.35, 330, "throw_wind"),
    K(5.42, 330, "throw", ease="snap"), K(5.60, 330, "idle2"),
    K(5.95, 330, "taunt"), K(6.20, 330, "taunt"),
    K(6.26, 334, "slash_wind"),
    *run(6.30, 6.72, 334, 472),
    K(6.80, 474, "slash", ease="snap"),
    K(6.96, 440, "hit", ease="out"),
    K(7.30, 380, "idle2", ease="out"),
    K(7.40, 380, "idle"),
    *run(7.42, 7.80, 380, 545),
    K(7.84, 545, "guard"),
    K(7.95, 545, "hit", ease="snap"),
    K(8.20, 478, "hit", ease="out"),
    K(8.28, 478, "kick_wind"),
    K(8.44, 572, "kick", ease="snap"),
    K(8.66, 566, "idle2"),
    K(8.76, 566, "slash_wind"),
    K(8.88, 642, "slash", ease="snap"),
    K(9.10, 642, "idle2"),
    K(9.30, 640, "hit2", ease="snap"),
    K(9.62, 540, "hit2", ease="out"),
    K(9.74, 540, "duck"),
    # saut + plongeon
    K(9.98, 590, "tuck", air=70, ease="out"),
    K(10.22, 665, "tuck", air=215, ease="out"),
    K(10.46, 742, "dive", air=118, ease="in"),
    K(10.52, 752, ("knocked", {"rot": -20}), air=122, ease="snap"),
    K(10.82, 640, ("knocked", {"rot": -230}), air=245, ease="out"),
    K(11.40, 440, ("knocked", {"rot": -450}), air=0, ease="in"),
    K(11.41, 440, ("down", {"rot": -90}), ease="lin"),
    K(11.95, 436, "down"),
    K(12.35, 436, "getup", ease="out"),
    K(12.75, 424, "slash_wind", ease="out"),
    *run(12.85, 13.50, 424, 598),
    K(13.64, 604, "slash", ease="snap"),
    K(13.71, 604, "slash"),
    # coup final : envol au ralenti
    K(13.80, 568, ("knocked", {"rot": -40}), air=38, ease="snap"),
    K(14.30, 360, ("knocked", {"rot": -330}), air=185, ease="out"),
    K(15.00, 150, ("knocked", {"rot": -630}), air=70, ease="in"),
    K(15.22, 96, ("knocked", {"rot": -800}), air=0, ease="in"),
    K(15.23, 96, ("down", {"rot": -90}), ease="lin"),
    K(15.50, 70, "down", ease="out"),
    K(30, 70, "down"),
]

DEKU = [
    K(0, 950, "idle"), K(.7, 950, "idle2"), K(1.4, 950, "idle"), K(2.1, 950, "idle2"), K(2.4, 950, "idle"),
    K(2.9, 946, "idle2"),
    K(3.10, 906, "guard", ease="out"),
    K(3.47, 914, "guard", ease="snap"),
    K(3.58, 902, "guard"),
    K(3.80, 906, "guard"), K(3.84, 914, "guard", ease="snap"),
    K(3.90, 898, "punch_wind", ease="out"),
    K(3.99, 866, "punch", ease="snap"),
    K(4.22, 866, "punch"),
    K(4.38, 862, "idle2"),
    *run(4.42, 4.86, 862, 640),
    K(4.92, 640, "guard"),
    K(5.18, 640, "guard"), K(5.22, 640, "swat", ease="snap"), K(5.30, 640, "guard"),
    K(5.33, 640, "guard"), K(5.37, 640, "swat", ease="snap"), K(5.45, 640, "guard"),
    K(5.48, 640, "guard"), K(5.52, 640, "swat", ease="snap"), K(5.62, 640, "guard"),
    K(5.80, 700, "charge", ease="out"),
    K(6.30, 772, "charge"),
    K(6.55, 792, "punch_wind"),
    K(6.80, 788, "punch", ease="snap"),
    K(6.97, 828, "hit", ease="out"),
    K(7.30, 862, "guard", ease="out"),
    *run(7.45, 7.80, 862, 745),
    K(7.84, 745, "punch_wind"),
    K(7.95, 740, "punch", ease="snap"),
    K(8.22, 740, "guard"),
    K(8.46, 748, "guard"),
    K(8.50, 764, "hit", ease="snap"),
    K(8.72, 802, "hit", ease="out"),
    K(8.82, 802, "guard"),
    K(8.90, 818, "hit2", ease="snap"),
    K(9.16, 814, "guard", ease="out"),
    K(9.22, 812, "kick_wind"),
    K(9.30, 800, "kick", ease="snap"),
    K(9.58, 806, "idle2"),
    K(9.95, 806, "guard"),
    K(10.30, 802, "upper_wind", ease="out"),
    K(10.48, 792, "upper", ease="snap"),
    K(10.85, 800, "idle2"),
    K(11.20, 822, "charge", ease="out"),
    K(12.75, 830, "charge"),
    K(13.30, 834, "smash_wind", ease="out"),
    K(13.45, 834, "smash_wind"),
    K(13.72, 792, "smash", ease="snap"),
    K(14.60, 786, "smash", ease="out"),
    K(15.40, 792, "idle2", ease="out"),
    K(16.30, 780, "idle"),
    K(17.20, 776, "victory", ease="out"),
    K(30, 776, "victory"),
]

# Segments où Deku est entouré d'éclairs (t0, t1, niveau)
AURAS = [(4.92, 5.70, 1), (5.80, 6.95, 2), (11.20, 14.2, 3), (14.2, 15.8, 2), (15.8, 16.8, 1)]
# Ralentis (t0, t1, vitesse)
SLOWMO = [(13.72, 14.30, 0.26), (14.30, 15.40, 0.75)]
END_GT = 21.0

# Points de vie : (temps, qui, dégâts)
DAMAGE = [(6.80, "T", 6), (6.80, "D", 6), (7.95, "T", 15), (8.44, "D", 12),
          (8.88, "D", 14), (9.30, "T", 10), (10.50, "T", 18), (13.72, "T", 51)]

# Événements : (t, type, params)
HIT_Y = GROUND - 195
EVENTS = [
    (2.45, "text", dict(s="FIGHT!", dur=1.0, pos=(640, 195), col=(255, 215, 60), size=140)),
    (2.9, "whoosh", {}),
    (3.47, "hit", dict(x=868, y=HIT_Y, kind="clang", stop=0.05)),
    (3.50, "text", dict(s="CLANG!", dur=0.5, pos=(780, 165), col=(255, 240, 180), size=64)),
    (3.82, "hit", dict(x=872, y=HIT_Y - 30, kind="clang", stop=0.04)),
    (3.98, "whoosh", {}),
    (3.99, "streak", dict(p0=(830, HIT_Y - 5), p1=(560, HIT_Y - 5), dur=0.25, w=9)),
    (4.40, "whoosh", {}),
    (4.75, "dust", dict(x=330, y=GROUND, n=12)),
    (5.12, "knife", dict(t1=5.22, x0=430, y0=HIT_Y - 5, x1=585, y1=HIT_Y - 25, v=(260, -520))),
    (5.27, "knife", dict(t1=5.37, x0=430, y0=HIT_Y - 5, x1=585, y1=HIT_Y - 5, v=(180, -480))),
    (5.42, "knife", dict(t1=5.52, x0=430, y0=HIT_Y - 5, x1=585, y1=HIT_Y + 15, v=(220, -520))),
    (5.22, "hit", dict(x=585, y=HIT_Y - 25, kind="clang", stop=0.0)),
    (5.37, "hit", dict(x=585, y=HIT_Y - 5, kind="clang", stop=0.0)),
    (5.52, "hit", dict(x=585, y=HIT_Y + 15, kind="clang", stop=0.0)),
    (5.9, "text", dict(s="FULL COWL!", dur=1.1, pos=(900, 165), col=(110, 255, 170), size=74)),
    (6.5, "whoosh", {}),
    (6.80, "hit", dict(x=628, y=HIT_Y, kind="clash", stop=0.12, invert=True)),
    (6.82, "ring", dict(x=628, y=HIT_Y, r=260, dur=0.45, w=16)),
    (6.84, "text", dict(s="CLASH!!", dur=0.7, pos=(640, 170), col=(255, 255, 255), size=100)),
    (7.55, "whoosh", {}),
    (7.95, "hit", dict(x=578, y=HIT_Y, kind="punch", stop=0.07)),
    (7.98, "text", dict(s="SMASH!", dur=0.5, pos=(560, 165), col=(120, 255, 175), size=80)),
    (8.44, "hit", dict(x=640, y=HIT_Y + 25, kind="kick", stop=0.07)),
    (8.47, "text", dict(s="KICK!", dur=0.45, pos=(560, 165), col=(255, 200, 90), size=76)),
    (8.88, "hit", dict(x=772, y=HIT_Y - 15, kind="slash", stop=0.07)),
    (8.88, "streak", dict(p0=(730, HIT_Y - 90), p1=(800, HIT_Y + 40), dur=0.3, w=11)),
    (8.92, "text", dict(s="SLASH!", dur=0.45, pos=(700, 165), col=(255, 120, 130), size=76)),
    (9.30, "hit", dict(x=680, y=HIT_Y + 10, kind="kick", stop=0.07)),
    (9.33, "text", dict(s="SHOOT STYLE!", dur=0.7, pos=(640, 165), col=(120, 255, 175), size=66)),
    (9.95, "whoosh", {}),
    (10.50, "hit", dict(x=752, y=GROUND - 270, kind="upper", stop=0.10)),
    (10.53, "text", dict(s="UPPERCUT!", dur=0.7, pos=(660, 165), col=(255, 255, 255), size=80)),
    (11.40, "dust", dict(x=440, y=GROUND, n=22)),
    (11.40, "shake", dict(mag=14, dur=0.4)),
    (11.40, "boom", {}),
    (11.30, "text", dict(s="ONE FOR ALL  100%", dur=1.4, pos=(840, 165), col=(110, 255, 170), size=64)),
    (13.72, "hit", dict(x=664, y=HIT_Y - 5, kind="final", stop=0.32, invert=True)),
    (13.72, "ring", dict(x=664, y=HIT_Y, r=520, dur=0.7, w=26)),
    (13.78, "ring", dict(x=664, y=HIT_Y, r=330, dur=0.5, w=14)),
    (13.76, "text", dict(s="DETROIT SMASH!!", dur=1.5, pos=(640, 175), col=(130, 255, 180), size=96)),
    (15.22, "dust", dict(x=96, y=GROUND, n=30)),
    (15.22, "shake", dict(mag=20, dur=0.6)),
    (15.22, "boom", {}),
    (15.45, "text", dict(s="K.O.", dur=2.0, pos=(640, 250), col=(255, 80, 70), size=220, hold=True)),
    (17.30, "text", dict(s="DEKU WINS", dur=3.2, pos=(470, 250), col=(120, 255, 175), size=112, hold=True)),
]

# ─────────────────────────────────────────────────────────────────────────────
#  CAMÉRA, DÉCOR
# ─────────────────────────────────────────────────────────────────────────────


class Cam:
    def __init__(self):
        self.cx, self.cy, self.z = 640.0, 440.0, 1.0
        self.ox = self.oy = 0.0

    def p(self, x, y):
        return ((x - self.cx - self.ox) * self.z + W / 2) * SS, ((y - self.cy - self.oy) * self.z + H / 2) * SS

    def k(self, v=1.0):
        return v * self.z * SS


def make_background():
    """Ciel nocturne, lune, nuages, ruines lointaines. Taille 1.5× l'écran (parallaxe)."""
    rng = random.Random(7)
    BW, BH = int(W * SS * 1.5), int(H * SS * 1.5)
    y = np.linspace(0, 1, BH)[:, None]
    top, mid, bot = np.array([10, 12, 26]), np.array([44, 38, 66]), np.array([112, 78, 92])
    g = np.where(y < .6, top + (mid - top) * (y / .6)[..., None] if False else 0, 0)
    arr = np.zeros((BH, BW, 3), dtype=np.float32)
    t = y[:, 0]
    for c in range(3):
        col = np.where(t < .62, top[c] + (mid[c] - top[c]) * (t / .62), mid[c] + (bot[c] - mid[c]) * ((t - .62) / .38))
        arr[:, :, c] = col[:, None]
    img = Image.fromarray(arr.clip(0, 255).astype(np.uint8), "RGB")
    # nuages (bruit flou)
    cl = Image.new("L", (BW // 8, BH // 8), 0)
    d = ImageDraw.Draw(cl)
    for _ in range(46):
        cx, cy = rng.randint(0, BW // 8), rng.randint(0, int(BH / 8 * .7))
        rw, rh = rng.randint(30, 120), rng.randint(6, 22)
        d.ellipse([cx - rw, cy - rh, cx + rw, cy + rh], fill=rng.randint(40, 110))
    cl = cl.filter(ImageFilter.GaussianBlur(9)).resize((BW, BH), Image.BICUBIC)
    img = Image.composite(Image.new("RGB", (BW, BH), (88, 80, 110)), img, cl.point(lambda v: int(v * .55)))
    # lune
    mx, my, mr = int(BW * .70), int(BH * .22), int(BH * .075)
    glow = Image.new("RGB", (BW, BH), 0)
    ImageDraw.Draw(glow).ellipse([mx - mr * 3, my - mr * 3, mx + mr * 3, my + mr * 3], fill=(60, 66, 100))
    glow = glow.filter(ImageFilter.GaussianBlur(mr * 1.2))
    img = ImageChops.add(img, glow)
    d = ImageDraw.Draw(img)
    d.ellipse([mx - mr, my - mr, mx + mr, my + mr], fill=(232, 232, 244))
    d.ellipse([mx - mr * .35, my - mr * .1, mx + mr * .05, my + mr * .3], fill=(205, 207, 224))
    d.ellipse([mx + mr * .2, my - mr * .55, mx + mr * .55, my - mr * .2], fill=(212, 214, 230))
    # ruines lointaines
    base = int(BH * .70)
    x = 0
    while x < BW:
        bw = rng.randint(70, 190) * SS // 2 * 2
        bh = rng.randint(120, 520) * SS // 2
        col = rng.choice([(22, 22, 38), (28, 26, 44), (18, 19, 32)])
        top_y = base - bh
        pts = [(x, base + 80), (x, top_y + rng.randint(0, 40)), (x + bw * .3, top_y - rng.randint(0, 50)),
               (x + bw * .6, top_y + rng.randint(0, 70)), (x + bw, top_y + rng.randint(0, 30)), (x + bw, base + 80)]
        d.polygon(pts, fill=col)
        for _ in range(rng.randint(0, 6)):  # fenêtres allumées
            wx, wy = x + rng.randint(8, max(9, bw - 20)), top_y + rng.randint(60, max(61, bh - 30))
            d.rectangle([wx, wy, wx + 9 * SS, wy + 13 * SS], fill=rng.choice([(210, 170, 70), (160, 130, 60), (120, 160, 200)]))
        x += bw - rng.randint(0, 30)
    # brume au sol
    fog = Image.new("L", (BW, BH), 0)
    ImageDraw.Draw(fog).rectangle([0, int(BH * .66), BW, BH], fill=150)
    fog = fog.filter(ImageFilter.GaussianBlur(BH * .05))
    img = Image.composite(Image.new("RGB", (BW, BH), (92, 74, 96)), img, fog.point(lambda v: int(v * .6)))
    return img


def make_ground_props():
    """Rochers & dalle : coordonnées monde, générés une fois."""
    rng = random.Random(3)
    rocks = []
    for side in (-1, 1):
        for i in range(7):
            cx = (-120 - i * 90) if side < 0 else (1400 + i * 90)
            h = rng.randint(150, 520)
            w = rng.randint(130, 260)
            pts = [(cx - w / 2, GROUND + 30), (cx - w / 2 + rng.randint(-20, 30), GROUND - h * .55),
                   (cx - w * .15, GROUND - h), (cx + w * .2, GROUND - h * .8 - rng.randint(0, 50)),
                   (cx + w / 2, GROUND - h * .35), (cx + w / 2, GROUND + 30)]
            rocks.append((pts, rng.choice([(26, 28, 38), (34, 36, 48), (42, 44, 58)])))
    cracks = []
    for _ in range(40):
        x0 = rng.randint(-300, 1600)
        y0 = rng.randint(GROUND + 14, GROUND + 190)
        pts = [(x0, y0)]
        for _ in range(rng.randint(2, 5)):
            pts.append((pts[-1][0] + rng.randint(-60, 60), pts[-1][1] + rng.randint(-10, 20)))
        cracks.append(pts)
    chunks = []  # débris sur la dalle
    for _ in range(26):
        chunks.append((rng.randint(-200, 1500), GROUND + rng.randint(6, 150), rng.randint(8, 26)))
    return rocks, cracks, chunks


# ─────────────────────────────────────────────────────────────────────────────
#  PERSONNAGES
# ─────────────────────────────────────────────────────────────────────────────
LT, LH, UA, FA, TH, SH = 100, 36, 48, 46, 72, 72


def vdown(a, l):
    r = math.radians(a)
    return l * math.sin(r), l * math.cos(r)


def kinematics(p):
    """Points locaux (face à droite, hanche en (0,0), y vers le bas)."""
    t = math.radians(p["torso"])
    neck = (LT * math.sin(t), -LT * math.cos(t))
    ha = math.radians(p["torso"] + p["head"])
    headc = (neck[0] + LH * math.sin(ha), neck[1] - LH * math.cos(ha))
    sh = (neck[0] - 12 * math.sin(t), neck[1] + 12 * math.cos(t))

    def chain(origin, a1, a2, l1, l2):
        j = vdown(a1, l1)
        e = (origin[0] + j[0], origin[1] + j[1])
        k = vdown(a2, l2)
        return e, (e[0] + k[0], e[1] + k[1])

    fe, fh = chain(sh, p["fa_s"], p["fa_s"] + p["fa_e"], UA, FA)
    be, bh = chain(sh, p["ba_s"], p["ba_s"] + p["ba_e"], UA, FA)
    fk, ff = chain((0, 0), p["fl_h"], p["fl_h"] - p["fl_k"], TH, SH)
    bk, bf = chain((0, 0), p["bl_h"], p["bl_k"] and p["bl_h"] - p["bl_k"], TH, SH)
    return dict(hip=(0, 0), neck=neck, head=headc, sh=sh, fe=fe, fh=fh, be=be, bh=bh, fk=fk, ff=ff, bk=bk, bf=bf,
                ha=ha, t=t)


class Fighter:
    def __init__(self, name, track):
        self.name, self.track = name, track
        self.x = self.air = 0
        self.face = 1
        self.pose = None
        self.pts = None
        self.hipy = 0

    def update(self, gt, opp_x):
        self.x, self.air, self.pose = sample(self.track, gt)
        self.face = 1 if opp_x >= self.x else -1
        self.pts = kinematics(self.pose)
        # hanche posée au sol (point le plus bas) ou en l'air (hauteur fixe)
        rot = math.radians(self.pose["rot"])
        lows = []
        for k in ("head", "fh", "bh", "fe", "be", "fk", "bk", "ff", "bf", "neck"):
            x, y = self.pts[k]
            lows.append(x * math.sin(rot) + y * math.cos(rot) + (20 if k == "head" else 7))
        ground_y = GROUND - max(lows)
        air_y = GROUND - 150 - self.air
        w = min(1.0, self.air / 18.0)
        self.hipy = lerp(ground_y, air_y, w)

    def world(self, lx, ly):
        r = math.radians(self.pose["rot"])
        x = lx * math.cos(r) - ly * math.sin(r)
        y = lx * math.sin(r) + ly * math.cos(r)
        return self.x + self.face * x, self.hipy + y

    def joint(self, name):
        return self.world(*self.pts[name])


def limb(d, a, b, w, col):
    d.line([a, b], fill=col, width=max(1, int(w)))
    r = w / 2
    for q in (a, b):
        d.ellipse([q[0] - r, q[1] - r, q[0] + r, q[1] + r], fill=col)


def circ(d, c, r, col, outline=None):
    d.ellipse([c[0] - r, c[1] - r, c[0] + r, c[1] + r], fill=col, outline=outline)


def draw_fighter(d, f, cam, style, glowd=None):
    P_ = f.pts
    S = cam.k
    tf = lambda name: cam.p(*f.joint(name))
    tfl = lambda lx, ly: cam.p(*f.world(lx, ly))  # point local arbitrary

    HSC = 1.28

    def hf(dx, dy):  # repère de la tête (agrandi)
        dx, dy = dx * HSC, dy * HSC
        a = P_["ha"]
        return tfl(P_["head"][0] + dx * math.cos(a) - dy * math.sin(a), P_["head"][1] + dx * math.sin(a) + dy * math.cos(a))

    def tpoly(local_pts):
        return [tfl(*q) for q in local_pts]

    toga = style == "toga"
    c_skin = (238, 204, 184)
    if toga:
        c_arm, c_hand, c_thigh, c_shin, c_shoe = (232, 214, 158), c_skin, c_skin, (28, 28, 40), (110, 70, 50)
        c_tors, c_tors2 = (232, 214, 158), (200, 180, 128)
    else:
        c_arm, c_hand, c_thigh, c_shin, c_shoe = (34, 92, 62), (140, 150, 160), (30, 84, 58), (30, 84, 58), (120, 128, 140)
        c_tors, c_tors2 = (30, 84, 58), (22, 62, 44)

    def leg(hipn, kn, ft, shade=1.0):
        sc = lambda c: tuple(int(v * shade) for v in c)
        limb(d, tfl(0, 0), tfl(*P_[kn]), S(26), sc(c_thigh))
        limb(d, tfl(*P_[kn]), tfl(*P_[ft]), S(22), sc(c_shin))
        fx, fy = P_[ft]
        limb(d, tfl(fx, fy), tfl(fx + 20, fy + 3), S(15), sc(c_shoe))

    def arm(el, hd, shade=1.0, weapon=False):
        sc = lambda c: tuple(int(v * shade) for v in c)
        limb(d, tfl(*P_["sh"]), tfl(*P_[el]), S(22), sc(c_arm))
        limb(d, tfl(*P_[el]), tfl(*P_[hd]), S(19), sc(c_arm))
        circ(d, tfl(*P_[hd]), S(11 if toga else 13), sc(c_hand))
        if weapon:  # couteau dans la main
            hx, hy = P_[hd]
            ex, ey = P_[el]
            ang = math.atan2(hy - ey, hx - ex)
            tip = (hx + 40 * math.cos(ang), hy + 40 * math.sin(ang))
            base = (hx + 4 * math.cos(ang), hy + 4 * math.sin(ang))
            limb(d, tfl(*base), tfl(*tip), S(6), (226, 232, 242))
            limb(d, tfl(hx - 4 * math.cos(ang), hy - 4 * math.sin(ang)), tfl(*base), S(8), (60, 40, 40))

    # ── dos
    arm("be", "bh", 0.78)
    leg(0, "bk", "bf", 0.72)
    # ── torse
    nx, ny = P_["neck"]
    t = P_["t"]
    ux, uy = math.sin(t), -math.cos(t)  # haut (local)
    px, py = math.cos(t), math.sin(t)   # perpendiculaire
    torso_poly = [(-px * 22, -py * 22), (px * 22, py * 22), (nx + px * 27, ny + py * 27), (nx - px * 27, ny - py * 27)]
    d.polygon(tpoly(torso_poly), fill=c_tors)
    d.polygon(tpoly([(-px * 22, -py * 22), (-px * 6, -py * 6), (nx - px * 6, ny - py * 6), (nx - px * 27, ny - py * 27)]), fill=c_tors2)
    if toga:
        # jupe bleu marine + ceinture
        dn = (0, 1)
        sk = [(-px * 19 - ux * 8, -py * 19 - uy * 8), (px * 19 - ux * 8, py * 19 - uy * 8), (46, 52), (-40, 52)]
        sk = [(-px * 25, -py * 25 + 0), (px * 25, py * 25), (px * 52 + 6, 58), (-px * 52 - 2, 58)]
        d.polygon(tpoly(sk), fill=(30, 36, 80))
        d.line([tfl(-px * 25 + 1, -py * 25 + 2), tfl(px * 25 + 1, py * 25 + 2)], fill=(70, 90, 150), width=int(S(8)))
        # foulard rouge
        v = [(nx - px * 20, ny - py * 20), (nx + px * 20, ny + py * 20), (nx - ux * 44, ny - uy * 44)]
        d.polygon(tpoly(v), fill=(214, 40, 48))
    else:
        # capuche jaune
        hood = [(nx - px * 34 - ux * 4, ny - py * 34 - uy * 4), (nx + px * 34 - ux * 4, ny + py * 34 - uy * 4),
                (nx + px * 30 - ux * 36, ny + py * 30 - uy * 36), (nx - px * 30 - ux * 36, ny - py * 30 - uy * 36)]
        d.polygon(tpoly(hood), fill=(236, 190, 40))
        d.polygon(tpoly([hood[0], hood[3], (hood[3][0] + px * 8, hood[3][1] + py * 8), (hood[0][0] + px * 8, hood[0][1] + py * 8)]),
                  fill=(196, 148, 24))
        # ceinture grise
        d.line([tfl(-px * 22, -py * 22), tfl(px * 22, py * 22)], fill=(110, 118, 128), width=int(S(9)))
    # ── jambe avant, tête, bras avant
    leg(0, "fk", "ff", 1.0)

    # tête
    hc = tf("head")
    if toga:
        circ(d, hf(-4, -3), S(37.1), (206, 182, 120))                       # cheveux (fond)
        circ(d, hf(-17, -36), S(16.6), (222, 198, 136))                       # chignons
        circ(d, hf(6, -40), S(16.6), (222, 198, 136))
        circ(d, hf(2, 2), S(30.7), c_skin)                                   # visage
        bangs = [(-24, -8), (-22, -26), (4, -32), (26, -22), (26, -6), (20, -10), (14, -2), (8, -9), (2, -1), (-5, -9), (-12, -2), (-17, -9)]
        d.polygon([hf(*q) for q in bangs], fill=(222, 198, 136))
        for ex in (9, 21):                                                  # yeux jaunes à pupille fendue
            circ(d, hf(ex, 1), S(7.0), (230, 196, 60))
            d.line([hf(ex, -3), hf(ex, 5)], fill=(40, 30, 20), width=int(S(2.6)))
        circ(d, hf(6, 8), S(5.1), (240, 150, 150))                            # joues rouges
        circ(d, hf(24, 8), S(5.1), (240, 150, 150))
        d.line([hf(8, 13), hf(15, 16), hf(24, 12)], fill=(120, 40, 50), width=int(S(2.6)))  # sourire
        # écharpe sombre + « dents »
        d.polygon([hf(-14, 18), hf(24, 16), hf(26, 32), hf(-10, 34)], fill=(26, 28, 56))
        for i in range(5):
            d.polygon([hf(-8 + i * 7, 22), hf(-3 + i * 7, 22), hf(-5.5 + i * 7, 30)], fill=(240, 240, 245))
    else:
        # cheveux/casque vert sombre avec pointes
        spikes = [(-26, -2), (-28, -22), (-14, -16), (-12, -38), (0, -24), (8, -42), (16, -24), (30, -34), (30, -14), (36, -6)]
        d.polygon([hf(-24, 12)] + [hf(*q) for q in spikes] + [hf(26, 12)], fill=(24, 72, 46))
        circ(d, hc, S(33.3), (26, 78, 52))
        d.polygon([hf(*q) for q in [(-18, -16), (-4, -22), (14, -22), (28, -12), (30, 0), (18, 4), (4, -2), (-14, 2), (-22, -4)]], fill=(10, 20, 18))  # visière
        # yeux verts lumineux
        for ex in (10, 23):
            e = hf(ex, -8)
            circ(d, e, S(6.4), (120, 255, 175))
            circ(d, e, S(2.6), (255, 255, 255))
            if glowd is not None:
                circ(glowd, e, S(12.8), (50, 220, 120))
        # bouche : grille blanche
        d.polygon([hf(4, 8), hf(28, 5), hf(30, 21), hf(6, 24)], fill=(204, 210, 216))
        for i in range(4):
            d.line([hf(9 + i * 5, 8), hf(10 + i * 5, 22)], fill=(60, 66, 76), width=int(S(2.0)))
        d.line([hf(4, 15), hf(30, 13)], fill=(60, 66, 76), width=int(S(2.0)))
    arm("fe", "fh", 1.0, weapon=toga)


# ─────────────────────────────────────────────────────────────────────────────
#  EFFETS
# ─────────────────────────────────────────────────────────────────────────────

def bolt(dc, dg, rng, a, b, segs, jit, wcore, wglow, ccore=(225, 255, 240), cglow=(40, 230, 130)):
    pts = [a]
    dx, dy = b[0] - a[0], b[1] - a[1]
    L = math.hypot(dx, dy) or 1
    nx, ny = -dy / L, dx / L
    for i in range(1, segs):
        u = i / segs
        o = rng.uniform(-jit, jit)
        pts.append((a[0] + dx * u + nx * o, a[1] + dy * u + ny * o))
    pts.append(b)
    dg.line(pts, fill=cglow, width=int(wglow), joint="curve")
    dc.line(pts, fill=ccore, width=max(1, int(wcore)), joint="curve")


def aura_level(gt):
    for a, b, lv in AURAS:
        if a <= gt < b:
            u_in = min(1.0, (gt - a) / 0.25)
            u_out = min(1.0, (b - gt) / 0.4)
            return lv * min(u_in, u_out) if False else lv, min(u_in, u_out)
    return 0, 0


def build_particles():
    rng = random.Random(11)
    parts = []

    def spark(t, x, y, n, speed, col, life=0.4):
        for _ in range(n):
            a = rng.uniform(0, 2 * math.pi)
            s = speed * rng.uniform(.3, 1.0)
            parts.append(dict(t=t, x=x, y=y, vx=math.cos(a) * s, vy=math.sin(a) * s, life=life * rng.uniform(.6, 1.2), kind="spark", col=col, g=500))

    def debris(t, x, y, n, speed):
        for _ in range(n):
            a = rng.uniform(math.pi * 1.1, math.pi * 1.9)
            s = speed * rng.uniform(.3, 1.0)
            parts.append(dict(t=t, x=x + rng.uniform(-30, 30), y=y, vx=math.cos(a) * s, vy=math.sin(a) * s, life=rng.uniform(.6, 1.3), kind="debris",
                              col=rng.choice([(70, 72, 84), (92, 94, 108), (50, 52, 62)]), size=rng.uniform(5, 14), g=1300))

    def dust(t, x, y, n):
        for _ in range(n):
            parts.append(dict(t=t, x=x + rng.uniform(-60, 60), y=y - rng.uniform(0, 14), vx=rng.uniform(-220, 220), vy=rng.uniform(-90, -10),
                              life=rng.uniform(.5, 1.0), kind="dust", col=(150, 145, 160), size=rng.uniform(14, 34), g=0))

    for t, typ, p in EVENTS:
        if typ == "hit":
            k = p["kind"]
            big = {"clang": 14, "clash": 46, "punch": 26, "kick": 24, "slash": 22, "upper": 30, "final": 90}[k]
            col = (130, 255, 190) if k in ("punch", "upper", "final", "clash") else (255, 235, 170)
            spark(t, p["x"], p["y"], big, 700 if k != "final" else 1100, col, life=.45 if k != "final" else .9)
            if k in ("final", "upper", "clash"):
                debris(t, p["x"], GROUND, 12 if k != "final" else 30, 560 if k != "final" else 900)
        elif typ == "dust":
            dust(t, p["x"], p["y"], p["n"])
            debris(t, p["x"], p["y"], p["n"] // 2, 520)
    return parts


PARTS = build_particles()


def draw_text_pop(img, s, size, col, center, age, dur, hold=False, angle=-5):
    """Texte comic avec contour, effet de « pop »."""
    pop = min(1.0, age / 0.12)
    scale = lerp(1.7, 1.0, 1 - (1 - pop) ** 3)
    if age > dur - 0.2 and not hold:
        scale *= max(0.0, (dur - age) / 0.2)
    if scale <= 0.02:
        return
    f = font(FONT_COMIC, size * SS)
    tmp = Image.new("RGBA", (int(len(s) * size * SS * .9) + 80, int(size * SS * 1.9)), (0, 0, 0, 0))
    td = ImageDraw.Draw(tmp)
    bw = max(4, int(size * SS * .08))
    bb = td.textbbox((0, 0), s, font=f, stroke_width=bw)
    pos = ((tmp.width - (bb[2] - bb[0])) // 2 - bb[0], (tmp.height - (bb[3] - bb[1])) // 2 - bb[1])
    # ombre décalée
    td.text((pos[0] + bw, pos[1] + bw), s, font=f, fill=(0, 0, 0, 170), stroke_width=bw, stroke_fill=(0, 0, 0, 170))
    td.text(pos, s, font=f, fill=col + (255,), stroke_width=bw, stroke_fill=(15, 15, 25, 255))
    tmp = tmp.rotate(angle, resample=Image.BICUBIC, expand=True)
    tmp = tmp.resize((max(1, int(tmp.width * scale)), max(1, int(tmp.height * scale))), Image.BICUBIC)
    img.alpha_composite(tmp, (int(center[0] * SS - tmp.width / 2), int(center[1] * SS - tmp.height / 2)))


# ─────────────────────────────────────────────────────────────────────────────
#  SIMULATION DU TEMPS (hit-stop, ralenti)
# ─────────────────────────────────────────────────────────────────────────────

def simulate_time():
    stops = sorted([(t, p.get("stop", 0), p.get("invert", False)) for t, typ, p in EVENTS if typ == "hit" and p.get("stop", 0) > 0])
    used = [False] * len(stops)
    gts, flags = [], []
    gt = 0.0
    while gt < END_GT:
        gts.append(gt)
        flags.append(0)
        rate = 1.0
        for a, b, r in SLOWMO:
            if a <= gt < b:
                rate = r
        new = gt + rate / FPS
        fired = None
        for i, (t, d_, inv) in enumerate(stops):
            if not used[i] and gt < t <= new:
                fired = i
                break
        if fired is not None:
            used[fired] = True
            t, dur, inv = stops[fired]
            gt = t
            for j in range(max(1, int(round(dur * FPS)))):
                gts.append(gt)
                flags.append(2 if (inv and j < 2) else 1)
        else:
            gt = new
    return np.array(gts), flags


# ─────────────────────────────────────────────────────────────────────────────
#  RENDU D'UNE IMAGE
# ─────────────────────────────────────────────────────────────────────────────

class Renderer:
    def __init__(self):
        self.bg = make_background()
        self.rocks, self.cracks, self.chunks = make_ground_props()
        self.cam = Cam()
        self.toga = Fighter("toga", TOGA)
        self.deku = Fighter("deku", DEKU)
        self.zkick = []  # (vt0, amt)
        self.vig = self.make_vignette()
        self.intro_cache = None
        self.load_images()
        self.prev_x = {"toga": 330, "deku": 950}
        self.fonts = dict(name=font(FONT_COMIC, 30 * SS), num=font(FONT_BOLD, 40 * SS), small=font(FONT_BOLD, 18 * SS))
        self.hp_lag = {"T": 100.0, "D": 100.0}

    # --- ressources
    def load_images(self):
        a = os.path.join(HERE, "assets")
        self.toga_full = Image.open(os.path.join(a, "toga_full.png")).convert("RGB")
        self.toga_face = Image.open(os.path.join(a, "toga_face.png")).convert("RGB")
        self.deku_scene = Image.open(os.path.join(a, "deku_scene.png")).convert("RGB")

        def circ_portrait(im, box, size):
            c = im.crop(box).resize((size, size), Image.LANCZOS)
            m = Image.new("L", (size, size), 0)
            ImageDraw.Draw(m).ellipse([0, 0, size - 1, size - 1], fill=255)
            out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
            out.paste(c, (0, 0), m)
            return out

        ps = 84 * SS
        self.port_t = circ_portrait(self.toga_face, (140, 140, 940, 940), ps)
        self.port_d = circ_portrait(self.deku_scene, (330, 0, 1000, 665), ps)

    def make_vignette(self):
        yy, xx = np.mgrid[0:H, 0:W]
        d = np.sqrt(((xx - W / 2) / (W / 2)) ** 2 + ((yy - H / 2) / (H / 2)) ** 2)
        v = 1 - np.clip((d - .55) / .95, 0, 1) ** 1.6 * .55
        return v[..., None].astype(np.float32)

    # --- caméra
    def update_cam(self, gt, fi, vt):
        t, d = self.toga, self.deku
        mid = (t.x + d.x) / 2
        dist = abs(t.x - d.x)
        tz = max(0.95, min(1.32, 980 / (dist + 300)))
        # zoom de punch
        kick = 0.0
        for v0, amt in self.zkick:
            a = vt - v0
            if 0 <= a < 0.5:
                kick += amt * (1 - a / 0.5) ** 2
        tz += kick
        hi = max(t.air, d.air)
        tz = min(tz, max(0.8, 1.32 - hi / 380))
        ty = GROUND - 175 - hi * .6
        c = self.cam
        c.cx += (mid - c.cx) * .14
        c.cy += (ty - c.cy) * .12
        c.z += (tz - c.z) * .13
        c.cx = max(-60, min(1340, c.cx))
        # tremblement
        sx = sy = 0.0
        for t0, typ, p in EVENTS:
            if typ == "shake" or (typ == "hit" and p["kind"] in ("clash", "punch", "kick", "slash", "upper", "final")):
                tv = self.vt_of(t0)
                a = vt - tv
                mag = p.get("mag", {"clash": 16, "punch": 10, "kick": 9, "slash": 7, "upper": 13, "final": 30}.get(p.get("kind"), 8))
                dur = p.get("dur", 0.35 if p.get("kind") != "final" else 0.9)
                if 0 <= a < dur:
                    k = (1 - a / dur) ** 2 * mag
                    rr = random.Random(int(vt * 1000) // 16 + int(t0 * 100))
                    sx += rr.uniform(-1, 1) * k
                    sy += rr.uniform(-1, 1) * k
        c.ox, c.oy = sx / max(c.z, .1), sy / max(c.z, .1)

    # --- fond + décor monde
    def draw_world(self, img, d, shadow_d):
        c = self.cam
        # fond en parallaxe
        BW, BH = self.bg.size
        zb = 1 + (c.z - 1) * .35
        cw, ch = W * SS / zb, H * SS / zb
        # centre du fond décalé selon la caméra
        px = (c.cx - 640) * .10 * SS
        py = (c.cy - 440) * .06 * SS
        x0 = BW / 2 - cw / 2 + px
        y0 = BH * .5 - ch / 2 + py
        x0 = max(0, min(BW - cw, x0))
        y0 = max(0, min(BH - ch, y0))
        bg = self.bg.crop((int(x0), int(y0), int(x0 + cw), int(y0 + ch))).resize((W * SS, H * SS), Image.BILINEAR)
        img.paste(bg)
        # rochers latéraux
        for pts, col in self.rocks:
            d.polygon([c.p(x, y) for x, y in pts], fill=col)
        gy = c.p(0, GROUND)[1]
        # dalle de sol
        d.rectangle([0, gy, W * SS, H * SS], fill=(58, 58, 74))
        d.rectangle([0, gy, W * SS, gy + c.k(10)], fill=(104, 104, 124))
        d.rectangle([0, gy + c.k(10), W * SS, gy + c.k(22)], fill=(74, 74, 94))
        for pts in self.cracks:
            d.line([c.p(x, y) for x, y in pts], fill=(34, 34, 46), width=max(1, int(c.k(2))))
        for x, y, r in self.chunks:
            px_, py_ = c.p(x, y)
            d.polygon([(px_ - c.k(r), py_), (px_ - c.k(r * .3), py_ - c.k(r * .6)), (px_ + c.k(r * .7), py_ - c.k(r * .4)), (px_ + c.k(r), py_)], fill=(88, 88, 108))
        # ombres des combattants
        for f in (self.toga, self.deku):
            sx_, sy_ = c.p(f.x, GROUND + 14)
            s = 1 / (1 + f.air / 260)
            rw = c.k(64 * s)
            shadow_d.ellipse([sx_ - rw, sy_ - c.k(9) * s, sx_ + rw, sy_ + c.k(9) * s], fill=int(130 * s))

    # --- HUD
    def draw_hud(self, gt, vt):
        hud = Image.new("RGBA", (W * SS, H * SS), (0, 0, 0, 0))
        d = ImageDraw.Draw(hud)
        hp = {"T": 100.0, "D": 100.0}
        for t, who, dmg in DAMAGE:
            u = min(1.0, max(0.0, (gt - t) / 0.18))
            hp[who] -= dmg * (1 - (1 - u) ** 2)
        for k in hp:
            if hp[k] < self.hp_lag[k]:
                self.hp_lag[k] = max(hp[k], self.hp_lag[k] - 0.9)
            else:
                self.hp_lag[k] = hp[k]

        def bar(x_c, w, who, left):
            y0, h = 38, 30
            s = SS
            slant = 14

            def poly(frac):
                frac = max(0, frac / 100)
                if left:  # ancrée côté centre, se vide vers l'extérieur
                    xa, xb = x_c - w * frac, x_c
                else:
                    xa, xb = x_c, x_c + w * frac
                return [((xa + (slant if left else 0)) * s, y0 * s), ((xb + (0 if left else 0)) * s, y0 * s),
                        ((xb - (slant if left else 0)) * s, (y0 + h) * s), ((xa + 0) * s, (y0 + h) * s)] if left else \
                       [((xa) * s, y0 * s), ((xb) * s, y0 * s), ((xb - slant) * s, (y0 + h) * s), ((xa - slant) * s, (y0 + h) * s)]

            d.polygon(poly(100), fill=(18, 18, 28, 235), outline=(255, 255, 255, 230))
            if self.hp_lag[who] > hp[who]:
                d.polygon(poly(self.hp_lag[who]), fill=(240, 180, 40, 255))
            col = (90, 230, 120, 255) if hp[who] > 35 else (240, 70, 60, 255)
            if who == "T":
                col = (255, 120, 170, 255) if hp[who] > 35 else (240, 70, 60, 255)
            else:
                col = (90, 235, 150, 255) if hp[who] > 35 else (240, 70, 60, 255)
            if hp[who] > 0.2:
                d.polygon(poly(hp[who]), fill=col)
            # reflet
            if hp[who] > 0.2:
                pp = poly(hp[who])
                d.line([pp[0], pp[1]], fill=(255, 255, 255, 120), width=int(3 * s))

        bar(600, 480, "T", True)
        bar(680, 480, "D", False)
        # portraits
        for img_, cx in ((self.port_t, 78), (self.port_d, W - 78)):
            d.ellipse([(cx - 46) * SS, (53 - 46) * SS, (cx + 46) * SS, (53 + 46) * SS], fill=(14, 14, 22, 255), outline=(255, 255, 255, 255), width=3 * SS)
            hud.alpha_composite(img_, (int(cx * SS - img_.width / 2), int(53 * SS - img_.height / 2)))
        d.text((128 * SS, 74 * SS), "TOGA", font=self.fonts["name"], fill=(255, 150, 190, 255), stroke_width=3, stroke_fill=(10, 10, 20, 255))
        tw = d.textlength("DEKU", font=self.fonts["name"])
        d.text((W * SS - 128 * SS - tw, 74 * SS), "DEKU", font=self.fonts["name"], fill=(120, 255, 175, 255), stroke_width=3, stroke_fill=(10, 10, 20, 255))
        # chrono
        tm = 99 - int(max(0, min(gt, 15.4) - T_START) * 1.7)
        tm = max(tm, 0)
        d.rounded_rectangle([(W / 2 - 38) * SS, 30 * SS, (W / 2 + 38) * SS, 84 * SS], 10 * SS, fill=(18, 18, 28, 240), outline=(255, 255, 255, 255), width=3 * SS)
        s = f"{tm:02d}"
        tw = d.textlength(s, font=self.fonts["num"])
        d.text((W / 2 * SS - tw / 2, 36 * SS), s, font=self.fonts["num"], fill=(255, 235, 140, 255))
        return hud

    # --- effets additifs
    def draw_fx(self, gt, vt, fi, core, glow):
        c = self.cam
        dc, dg = ImageDraw.Draw(core), ImageDraw.Draw(glow)
        # particules
        for p in PARTS:
            age = gt - p["t"]
            if not (0 <= age < p["life"]):
                continue
            u = age / p["life"]
            x = p["x"] + p["vx"] * age
            y = p["y"] + p["vy"] * age + .5 * p["g"] * age * age
            if p["kind"] == "debris":
                if y > GROUND + 40:
                    y = GROUND + 40
                continue_flag = True
            sx, sy = c.p(x, y)
            if p["kind"] == "spark":
                vx, vy = p["vx"], p["vy"] + p["g"] * age
                n = math.hypot(vx, vy) or 1
                ln = c.k(.04 * n * (1 - u) + 6)
                ex, ey = sx - vx / n * ln, sy - vy / n * ln
                col = tuple(int(v * (1 - u * .7)) for v in p["col"])
                dc.line([(sx, sy), (ex, ey)], fill=col, width=max(1, int(c.k(3 * (1 - u) + 1))))
                dg.line([(sx, sy), (ex, ey)], fill=tuple(int(v * .6) for v in col), width=int(c.k(9)))
        # anneaux de choc, éclairs, speed-lines, couteaux, traînées
        for t0, typ, p in EVENTS:
            age = gt - t0
            if typ == "ring" and 0 <= age < p["dur"]:
                u = age / p["dur"]
                r = p["r"] * (1 - (1 - u) ** 3)
                sx, sy = c.p(p["x"], p["y"])
                rr = c.k(r)
                wd = max(1, int(c.k(p["w"] * (1 - u))))
                col = tuple(int(v * (1 - u)) for v in (200, 255, 225))
                dc.ellipse([sx - rr, sy - rr, sx + rr, sy + rr], outline=col, width=wd)
                dg.ellipse([sx - rr, sy - rr, sx + rr, sy + rr], outline=tuple(int(v * .6) for v in col), width=wd * 3)
            elif typ == "hit" and 0 <= age < .12:
                u = age / .12
                sx, sy = c.p(p["x"], p["y"])
                big = {"clang": 40, "clash": 110, "punch": 70, "kick": 60, "slash": 55, "upper": 80, "final": 220}[p["kind"]]
                r = c.k(big * (1 - u * .5))
                col = tuple(int(v * (1 - u)) for v in (255, 255, 255))
                # étoile d'impact
                pts = []
                rng = random.Random(int(t0 * 100))
                for i in range(14):
                    a = i / 14 * 2 * math.pi
                    rr = r * (1.0 if i % 2 == 0 else .35) * rng.uniform(.8, 1.2)
                    pts.append((sx + math.cos(a) * rr, sy + math.sin(a) * rr))
                dc.polygon(pts, fill=col)
                dg.ellipse([sx - r * 1.4, sy - r * 1.4, sx + r * 1.4, sy + r * 1.4], fill=tuple(int(v * .5) for v in col))
            elif typ == "streak" and 0 <= age < p["dur"]:
                u = age / p["dur"]
                a = p["p0"]; b = p["p1"]
                tip = (lerp(a[0], b[0], min(1, u * 3)), lerp(a[1], b[1], min(1, u * 3)))
                col = tuple(int(v * (1 - u)) for v in (255, 255, 255))
                dc.line([c.p(*a), c.p(*tip)], fill=col, width=max(1, int(c.k(p["w"] * (1 - u)))))
                dg.line([c.p(*a), c.p(*tip)], fill=tuple(int(v * .55) for v in col), width=int(c.k(p["w"] * 2.6)))
            elif typ == "knife":
                dur = p["t1"] - t0
                if 0 <= age < dur:
                    u = age / dur
                    x, y = lerp(p["x0"], p["x1"], u), lerp(p["y0"], p["y1"], u)
                    ang = 0.0
                    vis = True
                elif dur <= age < dur + .9:
                    a2 = age - dur
                    x = p["x1"] + p["v"][0] * a2
                    y = p["y1"] + p["v"][1] * a2 + 900 * a2 * a2
                    ang = a2 * 18
                else:
                    continue
                self_knife(dc, c, x, y, ang)
        # éclairs autour de Deku
        lv, k = aura_level(gt)
        if lv > 0:
            rng = random.Random(fi * 13 + 5)
            f = self.deku
            names = ["head", "sh", "fe", "fh", "be", "bh", "fk", "ff", "bk", "bf", "neck", "hip"]
            n = int((3 + 5 * lv) * k) + 1
            for _ in range(n):
                a = c.p(*f.joint(rng.choice(names)))
                ang = rng.uniform(0, 2 * math.pi)
                L = c.k(rng.uniform(40, 80 + 55 * lv))
                b = (a[0] + math.cos(ang) * L, a[1] + math.sin(ang) * L)
                bolt(dc, dg, rng, a, b, rng.randint(3, 6), c.k(14 + 6 * lv), c.k(2.2), c.k(9))
                if rng.random() < .35:  # embranchement
                    ang2 = ang + rng.uniform(-1, 1)
                    b2 = (b[0] + math.cos(ang2) * L * .5, b[1] + math.sin(ang2) * L * .5)
                    bolt(dc, dg, rng, b, b2, 3, c.k(8), c.k(1.5), c.k(6))
            # halo
            hx, hy = c.p(f.x, f.hipy - 70)
            rx, ry = c.k(70 + 22 * lv), c.k(150 + 25 * lv)
            dg.ellipse([hx - rx, hy - ry, hx + rx, hy + ry], fill=(int(4 * lv * k), int(22 * lv * k), int(13 * lv * k)))
            if lv >= 3:  # éclairs au sol
                for _ in range(3):
                    gx = f.x + rng.uniform(-120, 120)
                    a = c.p(gx, GROUND + 12)
                    b = (a[0] + rng.uniform(-c.k(60), c.k(60)), a[1] - c.k(rng.uniform(40, 120)))
                    bolt(dc, dg, rng, a, b, 4, c.k(12), c.k(2), c.k(8))
        # lignes de vitesse derrière un combattant lancé
        for f in (self.toga, self.deku):
            v = (f.x - self.prev_x[f.name]) * FPS
            if abs(v) > 420 and f.air < 20:
                rng = random.Random(fi * 3 + (1 if f.name == "toga" else 2))
                sgn = -1 if v > 0 else 1
                for _ in range(7):
                    y = GROUND - rng.uniform(30, 250)
                    xs = f.x + sgn * rng.uniform(30, 70)
                    a = c.p(xs, y)
                    b = c.p(xs + sgn * rng.uniform(80, 190), y)
                    dc.line([a, b], fill=(150, 150, 170), width=max(1, int(c.k(2))))

    def draw_ground_particles(self, d, gt):
        c = self.cam
        for p in PARTS:
            if p["kind"] not in ("dust", "debris"):
                continue
            age = gt - p["t"]
            if not (0 <= age < p["life"]):
                continue
            u = age / p["life"]
            x = p["x"] + p["vx"] * age * (1 - u * .4)
            y = p["y"] + p["vy"] * age + .5 * p["g"] * age * age
            if p["kind"] == "debris":
                y = min(y, GROUND + 40)
                sx, sy = c.p(x, y)
                r = c.k(p["size"])
                ang = age * 9
                pts = [(sx + math.cos(ang + k * 2.1) * r * (1 if k % 2 else .6), sy + math.sin(ang + k * 2.1) * r * (1 if k % 2 else .6)) for k in range(5)]
                d.polygon(pts, fill=p["col"])
            else:
                sx, sy = c.p(x, y)
                r = c.k(p["size"] * (.6 + u))
                col = tuple(int(lerp(a, b, u)) for a, b in zip(p["col"], (60, 58, 76)))
                d.ellipse([sx - r, sy - r, sx + r, sy + r], fill=col)

    def vt_of(self, gt_ev):
        i = int(np.searchsorted(self.gts, gt_ev, side="left"))
        return min(i, len(self.gts) - 1) / FPS

    # --- intro
    def render_intro(self, gt):
        """Écran de présentation : deux panneaux obliques avec les images fournies."""
        S = SS
        img = Image.new("RGB", (W * S, H * S), (10, 10, 18))
        d = ImageDraw.Draw(img)
        # fond : lignes de vitesse
        rng = random.Random(2)
        for i in range(70):
            y = rng.randint(0, H * S)
            x0 = rng.randint(0, W * S)
            L = rng.randint(80, 480) * S
            sh = int(rng.uniform(20, 55))
            off = (gt * rng.uniform(400, 1200) * S) % (W * S * 1.5)
            xs = (x0 - off) % (W * S + L) - L
            d.line([(xs, y), (xs + L, y)], fill=(sh, sh, sh + 10), width=int(rng.randint(1, 3) * S))
        slide = EASE["out"](min(1, gt / 0.55))
        # panneaux
        pw, ph, sk = 640, 720, 90

        def panel(src, box, left):
            crop = src.crop(box)
            crop = crop.resize((int(pw * S), int(ph * S)), Image.LANCZOS)
            m = Image.new("L", (pw * S, ph * S), 0)
            if left:
                poly = [(0, 0), ((pw) * S, 0), ((pw - sk) * S, ph * S), (0, ph * S)]
            else:
                poly = [(sk * S, 0), (pw * S, 0), (pw * S, ph * S), (0, ph * S)]
            ImageDraw.Draw(m).polygon(poly, fill=255)
            return crop, m

        tc, tm = panel(self.toga_full, (30, 0, 700, 758), True)
        dc_, dm = panel(self.deku_scene, (250, 0, 1000, 665), False)
        # légère mise à l'échelle (zoom lent)
        off = int((1 - slide) * 700 * S)
        zoom = 1 + gt * 0.015
        img.paste(tc, (-off, 0), tm)
        img.paste(dc_, (W * S - pw * S + off, 0), dm)
        # liseré
        d.line([((pw - sk) * S - off, ph * S), (pw * S - off, 0)], fill=(255, 150, 190), width=6 * S)
        d.line([((W - pw) * S + off, ph * S), ((W - pw + sk) * S + off, 0)], fill=(120, 255, 175), width=6 * S)
        # voiles de couleur
        ov = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
        od = ImageDraw.Draw(ov)
        od.polygon([(0, H * S * .62), (pw * S - off, H * S * .62), ((pw - sk * .6) * S - off, H * S), (0, H * S)], fill=(10, 8, 20, 200))
        od.polygon([((W - pw) * S + off + sk * .6 * S, H * S * .62), (W * S, H * S * .62), (W * S, H * S), ((W - pw) * S + off, H * S)], fill=(10, 8, 20, 200))
        img = Image.alpha_composite(img.convert("RGBA"), ov)
        # noms
        if gt > 0.45:
            a = min(1, (gt - 0.45) / .25)
            draw_text_pop(img, "TOGA", 120, (255, 150, 195), (300, 560), gt - .45, 9, hold=True, angle=-4)
            draw_text_pop(img, "DEKU", 120, (125, 255, 180), (980, 560), gt - .45, 9, hold=True, angle=-4)
        # VS
        if gt > 0.8:
            draw_text_pop(img, "VS", 190, (255, 235, 90), (640, 330), gt - .8, 9, hold=True, angle=-6)
        # flash de transition vers le combat
        if gt > 2.05:
            a = min(1, (gt - 2.05) / .3)
            img = Image.blend(img, Image.new("RGBA", img.size, (255, 255, 255, 255)), a * .9)
        return img.convert("RGB")

    # --- une image complète
    def render(self, gt, fi, vt, flag):
        if gt < T_START - 0.35:
            return self.render_intro(gt).resize((W, H), Image.LANCZOS)
        c = self.cam
        self.toga.update(gt, self.deku.x if self.deku.pose else 950)
        self.deku.update(gt, self.toga.x)
        self.update_cam(gt, fi, vt)
        img = Image.new("RGB", (W * SS, H * SS))
        d = ImageDraw.Draw(img)
        shadow = Image.new("L", (W * SS, H * SS), 0)
        self.draw_world(img, d, ImageDraw.Draw(shadow))
        img.paste((8, 8, 16), mask=shadow)
        glowmask = Image.new("RGB", (W * SS, H * SS), 0)
        gd = ImageDraw.Draw(glowmask)
        self.draw_ground_particles(d, gt)
        draw_fighter(d, self.toga, c, "toga")
        draw_fighter(d, self.deku, c, "deku", glowd=gd)
        core = Image.new("RGB", (W * SS, H * SS), 0)
        self.draw_fx(gt, vt, fi, core, glowmask)
        img = ImageChops.add(img, core)
        frame = img.resize((W, H), Image.LANCZOS)
        g = glowmask.resize((W // 2, H // 2), Image.BILINEAR).filter(ImageFilter.GaussianBlur(7)).resize((W, H), Image.BILINEAR)
        frame = ImageChops.add(frame, g)
        # impact-frame : inversion
        if flag == 2:
            frame = ImageChops.invert(frame).convert("L").point(lambda v: min(255, int(v * 1.25))).convert("RGB")
        # vignette
        arr = np.asarray(frame, dtype=np.float32) * self.vig
        # grade : léger virage bleu/violet, plus de contraste
        arr = (arr - 128) * 1.06 + 128
        frame = Image.fromarray(arr.clip(0, 255).astype(np.uint8))
        # flash blanc sur impacts
        for t0, typ, p in EVENTS:
            if typ == "hit" and p["kind"] in ("clash", "final") and flag != 2:
                a = gt - t0
                if 0 <= a < .25:
                    frame = Image.blend(frame, Image.new("RGB", (W, H), (255, 255, 255)), (1 - a / .25) * (.65 if p["kind"] == "final" else .4))
        # HUD + texte
        top = Image.new("RGBA", (W * SS, H * SS), (0, 0, 0, 0))
        hud = self.draw_hud(gt, vt)
        top.alpha_composite(hud)
        for t0, typ, p in EVENTS:
            if typ == "text":
                age = gt - t0
                if 0 <= age < p["dur"] + (0.0 if p.get("hold") else 0):
                    draw_text_pop(top, p["s"], p["size"], p["col"], p["pos"], age, p["dur"], p.get("hold", False),
                                  angle=-6 if p["size"] > 90 else -4)
        fr = frame.convert("RGBA")
        fr.alpha_composite(top.resize((W, H), Image.LANCZOS))
        # fondu d'entrée (blanc → combat) et de sortie
        out = fr.convert("RGB")
        if gt < T_START + 0.15:
            a = max(0, 1 - (gt - (T_START - .35)) / .5)
            out = Image.blend(out, Image.new("RGB", (W, H), (255, 255, 255)), a * .9)
        if gt > END_GT - 1.2:
            a = min(1, (gt - (END_GT - 1.2)) / 1.0)
            out = Image.blend(out, Image.new("RGB", (W, H), (0, 0, 0)), a)
        self.prev_x = {"toga": self.toga.x, "deku": self.deku.x}
        return out


def self_knife(dc, c, x, y, ang):
    """Couteau lancé : lame + manche."""
    L = 34
    a = (x - math.cos(ang) * L / 2, y - math.sin(ang) * L / 2)
    b = (x + math.cos(ang) * L / 2, y + math.sin(ang) * L / 2)
    dc.line([c.p(*a), c.p(*b)], fill=(230, 235, 245), width=max(1, int(c.k(5))))
    mid = (x - math.cos(ang) * L / 2, y - math.sin(ang) * L / 2)
    dc.line([c.p(*mid), c.p(mid[0] - math.cos(ang) * 12, mid[1] - math.sin(ang) * 12)], fill=(120, 80, 80), width=max(1, int(c.k(6))))


# ─────────────────────────────────────────────────────────────────────────────
#  AUDIO  (synthèse numpy)
# ─────────────────────────────────────────────────────────────────────────────
SR = 44100


def env_exp(n, decay):
    t = np.arange(n) / SR
    return np.exp(-t * decay)


def noise(n, seed=0):
    return np.random.RandomState(seed).uniform(-1, 1, n)


def lowpass(x, a):
    y = np.zeros_like(x)
    acc = 0.0
    for i in range(len(x)):  # lent mais sons courts
        acc += a * (x[i] - acc)
        y[i] = acc
    return y


def sfx(kind, seed=0):
    r = np.random.RandomState(seed)
    if kind == "boom":
        n = int(SR * .9)
        t = np.arange(n) / SR
        f = 90 * np.exp(-t * 4) + 28
        s = np.sin(2 * np.pi * np.cumsum(f) / SR) * env_exp(n, 4.2) * 1.0
        s += lowpass(noise(n, seed), .05) * env_exp(n, 7) * 1.2
        return s
    if kind in ("punch", "kick", "upper", "slash", "final", "clash"):
        dur = {"punch": .35, "kick": .35, "upper": .5, "slash": .28, "final": 1.6, "clash": .7}[kind]
        n = int(SR * dur)
        t = np.arange(n) / SR
        f0 = {"punch": 150, "kick": 120, "upper": 130, "slash": 220, "final": 70, "clash": 100}[kind]
        f = f0 * np.exp(-t * 14) + 38
        s = np.sin(2 * np.pi * np.cumsum(f) / SR) * env_exp(n, 9 if kind != "final" else 3)
        nz = noise(n, seed) * env_exp(n, 22 if kind != "final" else 6)
        s = s * 1.0 + nz * (.55 if kind != "slash" else .9)
        if kind in ("final", "clash", "upper"):
            s += lowpass(noise(n, seed + 1), .08) * env_exp(n, 5) * .9
        if kind == "slash":  # tranchant métallique
            for fr, a in ((2400, .3), (3700, .22), (5100, .15)):
                s += np.sin(2 * np.pi * fr * t) * env_exp(n, 16) * a
        return s * (1.5 if kind == "final" else 1.0)
    if kind == "clang":
        n = int(SR * .6)
        t = np.arange(n) / SR
        s = np.zeros(n)
        for fr, a in ((1650, 1), (2430, .8), (3590, .6), (4710, .45), (6200, .3)):
            s += np.sin(2 * np.pi * fr * t * (1 + r.uniform(-.01, .01))) * a * env_exp(n, 9 + fr / 900)
        return s * .5 + noise(n, seed) * env_exp(n, 60) * .5
    if kind == "whoosh":
        n = int(SR * .42)
        t = np.arange(n) / SR
        nz = noise(n, seed)
        # bruit filtré dont la fréquence monte puis redescend
        out = np.zeros(n)
        acc = 0.0
        a_curve = .02 + .45 * np.sin(np.pi * np.clip(t / .42, 0, 1)) ** 2
        for i in range(n):
            acc += a_curve[i] * (nz[i] - acc)
            out[i] = acc
        return out * np.sin(np.pi * np.clip(t / .42, 0, 1)) ** 1.3 * 2.4
    if kind == "knife":
        n = int(SR * .2)
        t = np.arange(n) / SR
        return noise(n, seed) * env_exp(n, 30) * np.minimum(1, t * 120) * .4
    return np.zeros(100)


def crackle(n, level, seed):
    """Grésillement électrique (éclairs verts)."""
    r = np.random.RandomState(seed)
    imp = (r.uniform(0, 1, n) < .004 * level).astype(float) * r.uniform(-1, 1, n)
    k = np.exp(-np.arange(300) / 22.0) * np.sin(np.arange(300) * .9)
    return np.convolve(imp, k, mode="same") * 1.6 + noise(n, seed + 3) * .03 * level


def build_audio(path, total_s, rend):
    n = int((total_s + .5) * SR)
    mix = np.zeros(n)
    bpm = 148
    beat = 60 / bpm

    def add(sig, t, g=1.0):
        i = int(t * SR)
        if i >= n or i < 0:
            return
        j = min(n, i + len(sig))
        mix[i:j] += sig[:j - i] * g

    # musique : gain par temps vidéo (ralenti = musique plus basse)
    def vt_of(g):
        return rend.vt_of(g)

    fight0 = vt_of(T_START)
    ko = vt_of(13.72)
    ko_end = vt_of(15.4)
    end_music = vt_of(16.2)
    music = np.zeros(n)
    kick_s = sfx_kick = None
    t = np.arange(int(SR * .3)) / SR
    kick = np.sin(2 * np.pi * np.cumsum(140 * np.exp(-t * 28) + 46) / SR) * np.exp(-t * 9)
    snare = (noise(len(t), 1) * np.exp(-t * 26) + np.sin(2 * np.pi * 190 * t) * np.exp(-t * 20) * .5)
    hat = np.diff(noise(int(SR * .08) + 1, 2)) * np.exp(-np.arange(int(SR * .08)) / SR * 70)
    roots = [55.0, 55.0, 65.41, 49.0]  # A1 A1 C2 G1
    bar_t = beat * 4
    bt = 0.0
    step = 0
    while bt < ko - .05:
        # intro : pad sombre + montée ; combat : batterie complète
        bi = int(bt / beat)
        if bt < fight0 - .05:
            if bi % 2 == 0:
                add(kick * .55, bt, .5 + .5 * bt / max(.1, fight0))
            if bt > fight0 - 1.0 and bi % 1 == 0:
                add(snare * .6, bt, .5)
        else:
            add(hat, bt + beat / 2, .35)
            add(hat, bt, .22)
            if bi % 2 == 0:
                add(kick, bt, .85)
            else:
                add(snare, bt, .6)
            if bi % 4 == 3:
                add(kick, bt + beat / 2, .6)
        step += 1
        bt += beat / 2 if bt >= fight0 - .05 else beat
    # basse en dents de scie sur toute la partie combat
    bt = fight0
    while bt < ko - .05:
        bar = int((bt - fight0) / bar_t) % 4
        f = roots[bar]
        L = int(SR * beat * .5)
        tt = np.arange(L) / SR
        saw = 2 * ((tt * f) % 1) - 1
        saw = lowpass(saw, .09) * np.exp(-tt * 5)
        add(saw, bt, .55)
        bt += beat / 2
    # nappe tendue pendant l'intro
    L = int(SR * (fight0 + .2))
    tt = np.arange(L) / SR
    pad = (np.sin(2 * np.pi * 110 * tt) + np.sin(2 * np.pi * 164.8 * tt) * .6 + np.sin(2 * np.pi * 220.7 * tt) * .4) * (tt / tt[-1]) ** 2 * .18
    add(pad, 0, 1.0)
    # fin : nappe douce (ralenti + victoire)
    L = int(SR * (total_s - ko + .3))
    tt = np.arange(L) / SR
    outro = (np.sin(2 * np.pi * 110 * tt) + np.sin(2 * np.pi * 138.6 * tt) * .7 + np.sin(2 * np.pi * 164.8 * tt) * .6) * .2 * np.exp(-tt * .25)
    add(outro, ko + .4, 1.0)

    # effets
    seed = 5
    for t_ev, typ, p in EVENTS:
        tv = vt_of(t_ev)
        if typ == "hit":
            k = p["kind"]
            add(sfx(k, seed), tv, {"clang": .7, "clash": 1.0, "final": 1.2}.get(k, .95))
            if k in ("clash", "final", "upper", "punch"):
                add(sfx("slash", seed + 7), tv, .35)
            seed += 1
        elif typ in ("whoosh", "knife", "boom"):
            add(sfx(typ, seed), tv, .55 if typ != "boom" else 1.1)
            seed += 1
        elif typ == "streak":
            add(sfx("whoosh", seed), tv - .05, .4)
            seed += 1
    # grésillements pendant les auras
    for a, b, lv in AURAS:
        va, vb = vt_of(a), vt_of(b)
        L = int((vb - va) * SR)
        env = np.minimum(1, np.arange(L) / (SR * .3)) * np.minimum(1, (L - np.arange(L)) / (SR * .4))
        add(crackle(L, lv, int(a * 10)) * env, va, .55 + .12 * lv)
        # bourdonnement grave
        tt = np.arange(L) / SR
        hum = np.sin(2 * np.pi * (60 + 25 * lv) * tt) * .1 * lv * env
        add(hum, va, 1.0)

    # limiteur doux + normalisation
    mix = np.tanh(mix * .9)
    mix = mix / max(1e-6, np.max(np.abs(mix))) * .92
    st = np.stack([mix, mix], axis=1)
    pcm = (st * 32767).astype(np.int16)
    with wave.open(path, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


# ─────────────────────────────────────────────────────────────────────────────
#  MAIN
# ─────────────────────────────────────────────────────────────────────────────

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=os.path.join(HERE, "toga_vs_deku.mp4"))
    ap.add_argument("--preview", default="", help="temps de jeu séparés par des virgules -> PNG dans preview/")
    ap.add_argument("--noaudio", action="store_true")
    args = ap.parse_args()

    gts, flags = simulate_time()
    r = Renderer()
    r.gts = gts
    r.zkick = [(r.vt_of(t0), .12 if p["kind"] != "final" else .35) for t0, typ, p in EVENTS if typ == "hit" and p["kind"] in ("clash", "punch", "kick", "upper", "final", "slash")]
    total_s = len(gts) / FPS

    if args.preview:
        os.makedirs(os.path.join(HERE, "preview"), exist_ok=True)
        wanted = [float(x) for x in args.preview.split(",")]
        # il faut rendre séquentiellement (caméra lissée) : on rend tout, on garde les images demandées
        idxs = {int(np.searchsorted(gts, w, side="left")): w for w in wanted}
        for fi, gt in enumerate(gts):
            if fi > max(idxs):
                break
            im = r.render(gt, fi, fi / FPS, flags[fi])
            if fi in idxs:
                im.save(os.path.join(HERE, "preview", f"t{idxs[fi]:05.2f}.png"))
        return

    wav = os.path.join(HERE, "_audio.wav")
    if not args.noaudio:
        print("audio…", flush=True)
        build_audio(wav, total_s, r)
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-"]
    if not args.noaudio:
        cmd += ["-i", wav]
    cmd += ["-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p"]
    if not args.noaudio:
        cmd += ["-c:a", "aac", "-b:a", "192k", "-shortest"]
    cmd += ["-movflags", "+faststart", args.out]
    ff = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for fi, gt in enumerate(gts):
        im = r.render(gt, fi, fi / FPS, flags[fi])
        ff.stdin.write(im.tobytes())
        if fi % 30 == 0:
            print(f"  {fi}/{len(gts)}", flush=True)
    ff.stdin.close()
    ff.wait()
    if os.path.exists(wav):
        os.remove(wav)
    print("OK ->", args.out, f"({total_s:.1f}s)")


if __name__ == "__main__":
    main()
