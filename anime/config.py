"""Global configuration for THE HUNTER AND THE HERO. Single source of truth for timing/resolution."""
import numpy as np

W, H = 2048, 1152
FPS = 24
DURATION_S = 60
N_FRAMES = FPS * DURATION_S           # 1440
SS = 2                                # supersampling factor for line art
NEAR = 0.05                           # near plane (m)
MASTER_SEED = 20260611

def rng(seed, *salt):
    """Deterministic RNG. Always use this (or np.random.default_rng(seed) directly)."""
    s = [int(seed)] + [int(x) for x in salt]
    return np.random.default_rng(s)

# (id, name, start_s, end_s)
SHOTS = [
    (1, "The Ruined City",        0.0,  5.0),
    (2, "The Girl Above",         5.0, 10.0),
    (3, "The Vigilante",         10.0, 15.0),
    (4, "First Contact",         15.0, 21.0),
    (5, "The Chase",             21.0, 28.0),
    (6, "Close-Quarters Sakuga", 28.0, 36.0),
    (7, "One For All",           36.0, 43.0),
    (8, "The Final Exchange",    43.0, 53.0),
    (9, "Aftermath",             53.0, 60.0),
]

def shot_frames(shot_id):
    for sid, _, a, b in SHOTS:
        if sid == shot_id:
            return int(round(a * FPS)), int(round(b * FPS))
    raise KeyError(shot_id)

def shot_of_frame(f):
    for sid, _, a, b in SHOTS:
        if int(round(a * FPS)) <= f < int(round(b * FPS)):
            return sid
    return SHOTS[-1][0]

def fr(t_seconds):
    return int(round(t_seconds * FPS))

# ---- Palettes (linear-ish sRGB 0..255). Cel colours: base / shadow1 / shadow2 / highlight ----
def rgb(h):
    h = h.lstrip('#'); return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))

PAL = {
    # Toga (reference image 1)
    "toga_hair":      dict(base=rgb("e9d49a"), sh1=rgb("c9b070"), sh2=rgb("8f7a4a"), hi=rgb("fff3c4")),
    "toga_skin":      dict(base=rgb("f8e0cf"), sh1=rgb("e7b9a2"), sh2=rgb("c08c80"), hi=rgb("fff4ec")),
    "toga_eye":       dict(base=rgb("e6b230"), sh1=rgb("b27b12"), sh2=rgb("5c3a08"), hi=rgb("fff6c8")),
    "toga_cardigan":  dict(base=rgb("e9d9a8"), sh1=rgb("c4b27c"), sh2=rgb("8f8052"), hi=rgb("fff2c8")),
    "toga_tie":       dict(base=rgb("c8281e"), sh1=rgb("8f1a14"), sh2=rgb("5a0f0c"), hi=rgb("ef5a48")),
    "toga_skirt":     dict(base=rgb("232a4a"), sh1=rgb("171c35"), sh2=rgb("0c0f20"), hi=rgb("3d4878")),
    "toga_sock":      dict(base=rgb("1c1c22"), sh1=rgb("121217"), sh2=rgb("08080b"), hi=rgb("3a3a46")),
    "toga_shoe":      dict(base=rgb("6a4430"), sh1=rgb("4a2e20"), sh2=rgb("2a1810"), hi=rgb("8f6448")),
    "toga_scarf":     dict(base=rgb("1b2240"), sh1=rgb("10152b"), sh2=rgb("080b18"), hi=rgb("3a4670")),
    "toga_teeth":     dict(base=rgb("f2efe6"), sh1=rgb("cfc9bb"), sh2=rgb("98917f"), hi=rgb("ffffff")),
    "toga_gear":      dict(base=rgb("3f6b45"), sh1=rgb("2b4b30"), sh2=rgb("162a1a"), hi=rgb("7fae7e")),
    "toga_canister":  dict(base=rgb("d8dce0"), sh1=rgb("a4abb3"), sh2=rgb("6c737d"), hi=rgb("ffffff")),
    # Dark Deku (reference image 2)
    "deku_suit":      dict(base=rgb("2c4a44"), sh1=rgb("1b312e"), sh2=rgb("0d1a19"), hi=rgb("5f8f84")),
    "deku_hood":      dict(base=rgb("26403c"), sh1=rgb("172926"), sh2=rgb("0a1413"), hi=rgb("558479")),
    "deku_scarf":     dict(base=rgb("d3b484"), sh1=rgb("a58759"), sh2=rgb("6e5a3a"), hi=rgb("f0d9ab")),
    "deku_glove":     dict(base=rgb("cfcfda"), sh1=rgb("9a9aae"), sh2=rgb("5e5e74"), hi=rgb("ffffff")),
    "deku_guard":     dict(base=rgb("b9bcc9"), sh1=rgb("858a9c"), sh2=rgb("4c5062"), hi=rgb("ffffff")),
    "deku_under":     dict(base=rgb("4a1a22"), sh1=rgb("2e0f15"), sh2=rgb("160709"), hi=rgb("7a2a36")),
    "deku_skin":      dict(base=rgb("e6c3ab"), sh1=rgb("c49a86"), sh2=rgb("8c6458"), hi=rgb("f6dccb")),
    "deku_eye":       dict(base=rgb("5fe0a0"), sh1=rgb("2a9a6a"), sh2=rgb("0e4a34"), hi=rgb("e8fff0")),
    # Energy / lighting
    "ofa":            dict(base=rgb("3cf2c8"), core=rgb("d8fff6"), deep=rgb("0b8f86"), edge=rgb("1fd0e0")),
    "whip":           dict(base=rgb("0b0f14"), edge=rgb("2ee8d0"), deep=rgb("020406")),
    "moon":           rgb("6f8fc8"),
    "streetlight":    rgb("f2c27a"),
    "lightning":      rgb("cfe0ff"),
    "ink":            rgb("12101a"),
}
