"""Procedural sound effects. Every function: f(rng, **params) -> (clip, pre_samples). clip mono or stereo float32,
the actual 'hit' lands at sample index `pre_samples` (so placement is sample-accurate against the cue time)."""
import numpy as np
from .audio_dsp import (SR, tvec, lp, hp, bp, resonator, tv_svf, onepole_lp, fade, pan_gains, phase_of, saw, soft_sat,
                        to_stereo, pan_sweep)


def _n(x, s=1.0):
    return int(x * s * SR)


def _noise(rng, n):
    return rng.standard_normal(n).astype(np.float32)


def _env_ad(n, a, tau):
    t = tvec(n)
    return (np.minimum(1.0, t / max(a, 1e-4)) * np.exp(-t / tau)).astype(np.float32)


def _tick(rng, f, tau, amp=1.0, noise_mix=0.25, dur=None):
    n = int((dur or min(0.4, tau * 7 + 0.004)) * SR)
    t = tvec(n)
    y = np.sin(2 * np.pi * f * t + rng.random() * 6.28) * np.exp(-t / tau)
    y = y + noise_mix * rng.standard_normal(n) * np.exp(-t / (tau * 0.4))
    return (y * amp * np.minimum(1.0, t / 0.0002)).astype(np.float32)


def _add(buf, clip, start, gain=1.0):
    start = int(start)
    if start >= len(buf) or start + len(clip) <= 0:
        return
    a = max(0, -start)
    b = min(len(clip), len(buf) - start)
    buf[start + a:start + b] += clip[a:b] * np.float32(gain)


def _patter(rng, buf, count, span, f_lo, f_hi, amp, tau_lo=0.004, tau_hi=0.03, skew=1.6, t0=0.0):
    """Random resonant gravel/stone ticks over `span` seconds, density decreasing with time (skew)."""
    for i in range(int(count)):
        t = t0 + span * rng.random() ** skew
        f = np.exp(rng.uniform(np.log(f_lo), np.log(f_hi)))
        tk = _tick(rng, f, rng.uniform(tau_lo, tau_hi), amp * rng.exponential(0.6) ** 0.9, 0.5)
        _add(buf, tk, int(t * SR))


# ------------------------------------------------------------------ footsteps / cloth / slides
def footstep(rng, who="toga", wet=1, **kw):
    toga = who == "toga"
    n = _n(0.7)
    t = tvec(n)
    base = (185 if toga else 95) * rng.uniform(0.9, 1.12)
    gain = (0.50 if toga else 1.0) * rng.uniform(0.85, 1.1)
    y = np.sin(phase_of(base * (1 + 0.8 * np.exp(-t / 0.02)))) * np.exp(-t / (0.028 if toga else 0.05)) * 0.9
    y = y.astype(np.float32)
    # leather/rubber slap
    y += lp(_noise(rng, n), 2600 if toga else 1500, 2) * _env_ad(n, 0.0005, 0.007) * 0.9
    # squelch: swept band of noise (water squeezed from sole)
    sq_dur = rng.uniform(0.07, 0.12)
    fc = np.where(t < sq_dur, (320 if not toga else 520) * (4.0 ** np.clip(t / sq_dur, 0, 1)), 1400)
    sq = tv_svf(_noise(rng, n), fc * rng.uniform(0.9, 1.1), 2.5, "bp") * _env_ad(n, 0.004, 0.05) * 3.2
    y += sq * (0.8 if toga else 1.0)
    if not toga:
        y += lp(_noise(rng, n), 260, 2) * _env_ad(n, 0.002, 0.06) * 1.5
    # splash tail
    sp = hp(_noise(rng, n), 2200 + rng.uniform(-300, 400), 2) * _env_ad(n, 0.01, 0.13 if toga else 0.2) * 0.35 * wet
    y += sp
    for i in range(int(rng.integers(3, 8))):
        tt = rng.uniform(0.03, 0.34)
        _add(y, _tick(rng, rng.uniform(2500, 6500), 0.004, 0.18 * rng.random() * wet, 0.4), int(tt * SR))
    return fade(y * np.float32(gain * 0.7), 0, _n(0.05)), 0


def cloth(rng, who="toga", **kw):
    toga = who == "toga"
    D = rng.uniform(0.22, 0.34) if toga else rng.uniform(0.35, 0.55)
    n = _n(D + 0.15)
    t = tvec(n)
    u = np.clip(t / D, 0, 1)
    f0, f1 = (1500, 3800) if toga else (500, 1500)
    fc = f0 * (f1 / f0) ** (u ** 0.8) * (1 + 0.1 * rng.standard_normal())
    env = np.sin(np.pi * u) ** 1.3 * (t < D)
    y = tv_svf(_noise(rng, n), fc, 0.9, "bp") * env.astype(np.float32) * (2.4 if toga else 3.0)
    if not toga:
        y += lp(_noise(rng, n), 380, 2) * env.astype(np.float32) * 1.4
        flut = 0.6 + 0.4 * np.sin(2 * np.pi * rng.uniform(22, 34) * t)
        y *= flut.astype(np.float32)
    else:
        # belt / pouch clinks
        for i in range(int(rng.integers(1, 4))):
            tt = rng.uniform(0.02, D)
            f = rng.uniform(2800, 5200)
            tk = _tick(rng, f, rng.uniform(0.012, 0.04), 0.5, 0.05) + 0.5 * _tick(rng, f * 1.51, 0.02, 0.5, 0)
            _add(y, tk, int(tt * SR), 0.5 * rng.uniform(0.5, 1.0))
    return fade(y * np.float32(0.28 if toga else 0.34), _n(0.004), _n(0.02)), 0


def slide(rng, who="toga", **kw):
    toga = who == "toga"
    D = rng.uniform(0.45, 0.8) * (0.85 if toga else 1.15)
    n = _n(D + 0.3)
    t = tvec(n)
    fc = (3200 if toga else 2300) * np.exp(-t / 0.35) + (700 if toga else 450)
    env = _env_ad(n, 0.006, D * 0.45) * (t < D)
    y = tv_svf(_noise(rng, n), fc, 1.2, "bp") * env * 2.5
    y += hp(_noise(rng, n), 3500, 2) * env * 0.35                                # water spray
    grit = np.zeros(n, dtype=np.float32)
    pos = rng.integers(0, int(D * SR), int(D * 700))
    grit[pos] = (rng.exponential(1.0, len(pos)) ** 1.5).astype(np.float32)
    y += resonator(grit, 1900, 900) * env * 3.0
    y += lp(_noise(rng, n), 220 if not toga else 330, 2) * env * (1.0 if not toga else 0.5) * 1.5
    return fade(y * np.float32(0.42 if toga else 0.6), _n(0.003), _n(0.1)), 0


# ------------------------------------------------------------------ impacts: crack / punch / block / debris
def crack(rng, strength=0.5, **kw):
    s = float(np.clip(strength, 0.1, 1.0))
    D = 0.6 + 1.5 * s
    n = _n(D)
    t = tvec(n)
    y = bp(_noise(rng, n), 1400, 9000, 2) * _env_ad(n, 0.0003, 0.007) * 1.6
    # fracture: jagged crackle burst
    cnt = int(60 + 200 * s)
    imp = np.zeros(n, dtype=np.float32)
    pos = (rng.random(cnt) ** 1.8 * (0.1 + 0.25 * s) * SR).astype(int)
    imp[pos] = rng.exponential(1.0, cnt).astype(np.float32) ** 1.3
    y += resonator(imp, rng.uniform(1500, 2800), 1400) * 2.3
    # rumble body
    y += lp(_noise(rng, n), 120 + 180 * s, 2) * _env_ad(n, 0.003, 0.18 + 0.3 * s) * (1.8 + 2.0 * s)
    y += (np.sin(phase_of(62 * (1 + 0.8 * np.exp(-t / 0.05)))) * np.exp(-t / (0.12 + 0.25 * s))).astype(np.float32) * (0.5 + 0.8 * s)
    # gravel patter
    _patter(rng, y, 8 + 36 * s, 0.35 + 1.0 * s, 1400, 5500, 0.2, 0.004, 0.025, t0=0.08)
    return fade(y * np.float32(0.24 + 0.2 * s), 0, _n(0.05)), 0


def punch(rng, strength=0.5, **kw):
    s = float(np.clip(strength, 0.1, 1.0))
    D = 0.5 + 1.4 * s
    n = _n(D)
    t = tvec(n)
    f0 = rng.uniform(78, 96)
    body = np.sin(phase_of(f0 * (1 + 1.1 * np.exp(-t / 0.03)))) * np.exp(-t / (0.06 + 0.07 * s))
    y = body.astype(np.float32) * (1.2 + 0.4 * s)
    y += lp(_noise(rng, n), 700, 2) * _env_ad(n, 0.0005, 0.035) * 1.6 * (0.6 + s)
    # shockwave boom
    boom = np.sin(phase_of(44 * (1 + 0.7 * np.exp(-t / 0.2)))) * np.exp(-t / (0.25 + 0.55 * s))
    y += boom.astype(np.float32) * (0.2 + 1.0 * s ** 1.3)
    # air burst
    y += bp(_noise(rng, n), 1200, 7500, 2) * _env_ad(n, 0.001, 0.05) * (0.5 + 1.2 * s) * 1.2
    if s > 0.65:
        y += bp(_noise(rng, n), 2500, 9000, 2) * _env_ad(n, 0.0002, 0.006) * 1.4 * s
        _patter(rng, y, 8 * s, 0.4, 1800, 6000, 0.12, 0.004, 0.02, t0=0.1)
    return fade(y * np.float32(0.26 + 0.28 * s), 0, _n(0.06)), 0


def block(rng, strength=0.5, **kw):
    s = float(np.clip(strength, 0.1, 1.0))
    n = _n(0.55)
    t = tvec(n)
    f0 = rng.uniform(135, 190)
    y = (np.sin(phase_of(f0 * (1 + 0.6 * np.exp(-t / 0.02)))) * np.exp(-t / 0.05)).astype(np.float32) * 1.0
    y += lp(_noise(rng, n), 1500, 2) * _env_ad(n, 0.0004, 0.025) * 1.5               # flesh / cloth thump
    bone = _tick(rng, rng.uniform(2800, 3700), 0.007, 0.55 * s, 0.6)
    _add(y, bone, 0)
    y += tv_svf(_noise(rng, n), 900 + 700 * np.exp(-t / 0.1), 0.9, "bp") * _env_ad(n, 0.002, 0.08) * 0.7   # cloth rustle
    _patter(rng, y, 2 + 6 * s, 0.35, 2000, 5500, 0.08, 0.004, 0.015, t0=0.05)
    y += np.sin(phase_of(58 * np.ones(n))).astype(np.float32) * np.exp(-t / 0.12).astype(np.float32) * 0.5 * s
    return fade(y * np.float32(0.28 + 0.22 * s), 0, _n(0.05)), 0


def debris_fall(rng, strength=0.5, **kw):
    s = float(np.clip(strength, 0.1, 1.0))
    D = 0.7 + 1.6 * s
    n = _n(D + 0.5)
    y = np.zeros(n, dtype=np.float32)
    cnt = int(4 + 26 * s)
    for i in range(cnt):
        tt = D * (rng.random() ** 1.5)
        big = rng.random() < 0.25 * s
        f = rng.uniform(1200, 4200) if not big else rng.uniform(500, 1500)
        tk = _tick(rng, f, rng.uniform(0.005, 0.03) * (2.0 if big else 1.0), 0.5 * rng.exponential(0.6) ** 0.8, 0.7)
        _add(y, tk, int(tt * SR))
        if big:
            th = lp(_noise(rng, _n(0.08)), 280, 2) * _env_ad(_n(0.08), 0.001, 0.025) * 1.2
            _add(y, th, int(tt * SR))
        if rng.random() < 0.3:      # small splash when it lands in water
            sp = hp(_noise(rng, _n(0.1)), 2500, 2) * _env_ad(_n(0.1), 0.004, 0.025) * 0.2
            _add(y, sp, int(tt * SR) + 200)
    y += lp(_noise(rng, n), 400, 2) * _env_ad(n, 0.05, 0.25 * s + 0.1) * 0.25 * s     # low rumble of falling mass
    return fade(y * np.float32(0.38), _n(0.003), _n(0.2)), 0


def shockwave(rng, strength=0.5, **kw):
    s = float(np.clip(strength, 0.1, 1.0))
    D = 1.0 + 1.2 * s
    n = _n(D)
    t = tvec(n)
    boom = np.sin(phase_of(40 * (1 + 0.9 * np.exp(-t / 0.15)))) * np.exp(-t / (0.35 + 0.6 * s))
    y = boom.astype(np.float32) * (0.4 + 1.1 * s)
    # sweeping noise (expanding ring)
    fc = 3200 * np.exp(-t / 0.25) + 160
    sw = tv_svf(_noise(rng, n), fc, 0.8, "bp") * _env_ad(n, 0.01, 0.2 + 0.2 * s) * (1.2 + 1.5 * s)
    y += sw
    y += lp(_noise(rng, n), 150, 2) * _env_ad(n, 0.003, 0.3) * 1.5 * s
    # water splash across puddles
    sp = hp(_noise(rng, n), 2000, 2) * _env_ad(n, 0.01, 0.2 + 0.2 * s) * (0.4 + 0.7 * s)
    drops = np.zeros(n, dtype=np.float32)
    pos = (rng.random(int(60 * s + 20)) ** 1.5 * 0.7 * SR).astype(int)
    drops[pos] = rng.exponential(1.0, len(pos)).astype(np.float32)
    sp += resonator(drops, 4300, 2500) * 2.0
    y += sp
    out = pan_sweep(y, -0.1, 0.1)
    return fade(out * np.float32(0.22 + 0.22 * s), 0, _n(0.1)), 0


def wall_break(rng, strength=1.0, **kw):
    s = float(np.clip(strength, 0.2, 1.0))
    D = 3.2
    n = _n(D)
    t = tvec(n)
    y = np.zeros(n, dtype=np.float32)
    for k, off in enumerate([0.0, 0.11, 0.27, 0.5]):
        c, _ = crack(rng, strength=0.7 * s, )
        _add(y, c, int(off * SR), 0.9 ** k)
    boom = np.sin(phase_of(36 * (1 + 0.8 * np.exp(-t / 0.2)))) * np.exp(-t / 1.0)
    y += boom.astype(np.float32) * 1.4 * s
    y += lp(_noise(rng, n), 200, 2) * _env_ad(n, 0.02, 0.6) * 2.0 * s
    d, _ = debris_fall(rng, strength=1.0)
    _add(y, d, int(0.35 * SR), 0.9)
    y += bp(_noise(rng, n), 2500, 8000, 2) * _env_ad(n, 0.05, 0.7) * 0.35                  # dust hiss
    return fade(y * np.float32(0.3), 0, _n(0.3)), 0


# ------------------------------------------------------------------ air displacement
def whoosh(rng, strength=0.6, mode=None, **kw):
    s = float(np.clip(strength, 0.1, 1.0))
    D = 0.32 + 0.45 * s + rng.uniform(-0.04, 0.04)
    n = _n(D + 0.1)
    t = tvec(n)
    u = np.clip(t / D, 0, 1)
    mode = mode or ("down" if rng.random() < 0.6 else "up")
    f_hi = 1500 + 3500 * s + rng.uniform(-300, 300)
    if mode == "down":                                    # Doppler fly-by: bright approach, darker departure
        fc = f_hi * (1.15 - 0.85 * u ** 0.7) + 250
    else:
        fc = f_hi * (0.25 + 0.9 * u ** 1.5) + 200
    pk = 0.45 + 0.15 * rng.random()
    env = np.where(u < pk, (u / pk) ** 1.6, ((1 - u) / (1 - pk)) ** 1.1) * (t < D)
    y = tv_svf(_noise(rng, n), fc, 1.0 + 0.8 * s, "bp") * env.astype(np.float32) * 3.0
    y += lp(_noise(rng, n), 350 + 250 * s, 2) * env.astype(np.float32) * (0.5 + 1.2 * s)         # air mass
    sgn = 1 if rng.random() < 0.5 else -1
    st = pan_sweep(y, -0.35 * sgn, 0.35 * sgn)
    return fade(st * np.float32(0.17 + 0.2 * s), _n(0.004), _n(0.03)), 0


# ------------------------------------------------------------------ electricity
def electric(rng, level=0.5, dur=0.5, **kw):
    lv = float(np.clip(level, 0.1, 1.0))
    D = float(dur)
    n = _n(D + 0.12)
    t = tvec(n)
    env = (np.minimum(1.0, t / 0.02) * np.clip((D - t) / 0.08 + 0.0, 0, 1)) * (t < D + 0.06)
    env = env.astype(np.float32)
    flick = (0.55 + 0.45 * np.clip(onepole_lp(rng.standard_normal(n), 0.004) * 12, -1, 1)).astype(np.float32)
    imp = np.zeros(n, dtype=np.float32)
    cnt = int((120 + 900 * lv) * D)
    pos = rng.integers(0, n, cnt)
    imp[pos] = (rng.exponential(1.0, cnt) ** 1.4).astype(np.float32)
    y = resonator(imp, 2600, 1800) * 2.4 + resonator(imp, 5200, 2500) * 1.6
    # 50/100 Hz mains-like buzz
    bz = saw(np.full(n, 50.0) * (1 + 0.004 * np.sin(2 * np.pi * 0.9 * t)), rng.random())
    bz = lp(bz, 900, 2) * 0.4 + 0.5 * np.sin(2 * np.pi * 100 * t + 1.0).astype(np.float32) * 0.4
    y += bz * (0.4 + 0.8 * lv) * 1.3
    # arcs: short high zaps
    for i in range(int(D * (6 + 30 * lv))):
        tt = rng.uniform(0, D)
        f = rng.uniform(4000, 11000)
        tn = _n(0.02)
        tz = np.arange(tn) / SR
        z = np.sin(2 * np.pi * (f + rng.uniform(-3000, 3000) * tz / 0.02) * tz) * np.exp(-tz / 0.006)
        _add(y, z.astype(np.float32), int(tt * SR), 0.35 * rng.random() * (0.3 + lv))
    y += hp(_noise(rng, n), 6000, 2) * 0.12 * lv * flick
    y *= env * flick
    st = pan_sweep(y, rng.uniform(-0.3, 0.3), rng.uniform(-0.3, 0.3))
    return fade(st * np.float32(0.16 + 0.18 * lv), _n(0.006), _n(0.04)), 0


def ofa_charge(rng, dur=1.0, **kw):
    """Rising humming electric energy; tonal stack is tuned on D so it fits the music."""
    D = float(dur)
    n = _n(D)
    t = tvec(n)
    u = t / D
    f = 73.42 * 2.0 ** (2.6 * u ** 1.3) * (1 + 0.004 * np.sin(2 * np.pi * 6 * t))
    y = saw(f, 0.0) * 0.8 + saw(f * 1.004, 0.3) * 0.6
    y = tv_svf(y, 250 + 5200 * u ** 1.4, 1.4, "lp")
    am = 1 - (0.25 + 0.5 * u) * (0.5 + 0.5 * np.sin(2 * np.pi * 50 * t)) * (0.5 + 0.5 * np.sin(2 * np.pi * 100 * t + 1))
    y = y * am.astype(np.float32)
    imp = np.zeros(n, dtype=np.float32)
    rate = 40 + 1200 * u ** 2
    p = np.cumsum(rate) / SR
    prob = rate / SR
    hit = rng.random(n) < prob
    imp[hit] = rng.exponential(1.0, int(hit.sum())).astype(np.float32)
    y += (resonator(imp, 3600, 2500) * 2.0) * (0.3 + u).astype(np.float32)
    y += bp(_noise(rng, n), 2500, 9000, 2) * (u ** 2).astype(np.float32) * 0.5
    y *= (0.12 + 0.88 * u ** 1.4).astype(np.float32)
    st = pan_sweep(y, -0.1, 0.1)
    return fade(st * np.float32(0.42), _n(min(0.02, D / 4)), _n(min(0.03, D / 4))), 0


def flash(rng, intensity=0.6, **kw):
    it = float(np.clip(intensity, 0.1, 1.0))
    D = 2.6
    n = _n(D)
    t = tvec(n)
    f1 = rng.uniform(5200, 6400)
    y = np.sin(2 * np.pi * f1 * t * (1 + 0.04 * np.exp(-t / 0.05))) * np.exp(-t / 0.07) * 0.55
    y += 0.3 * np.sin(2 * np.pi * f1 * 1.41 * t) * np.exp(-t / 0.04)
    ring = (np.sin(2 * np.pi * 3420 * t) + 0.7 * np.sin(2 * np.pi * 4130 * t + 1.0)) * np.exp(-t / (0.5 + 1.0 * it))
    ring *= (0.5 + 0.5 * np.sin(2 * np.pi * 0.35 * t + 0.4)) * 0.16 * it
    y = (y + ring).astype(np.float32)
    y += bp(_noise(rng, n), 2000, 9000, 2) * _env_ad(n, 0.0005, 0.02) * 0.5
    return fade(y * np.float32(0.3 * (0.4 + 0.6 * it)), 0, _n(0.4)), 0


def impact_frame(rng, style="bw", **kw):
    n = _n(0.12)
    t = tvec(n)
    y = (np.sin(2 * np.pi * 52 * t) * np.exp(-t / 0.035)).astype(np.float32) * 1.2
    _add(y, _tick(rng, 2300, 0.003, 0.9, 0.3, 0.03), 0)
    y += hp(_noise(rng, n), 4000, 2) * _env_ad(n, 0.0003, 0.004) * 0.5
    return fade(y * np.float32(0.4), 0, _n(0.02)), 0


# ------------------------------------------------------------------ blackwhip
def whip_emerge(rng, dur=1.0, **kw):
    D = max(0.25, float(dur))
    n = _n(D + 0.2)
    t = tvec(n)
    u = np.clip(t / D, 0, 1)
    env = (np.sin(np.pi * np.clip(u, 0, 1) ** 0.7) ** 0.8 * (t < D) + 0.0).astype(np.float32)
    env = np.maximum(env, 0) * np.minimum(1, 0.2 + u * 2)
    mod = np.abs(onepole_lp(rng.standard_normal(n), 1 / (2 * np.pi * 16)))
    mod = (mod / (np.mean(mod) + 1e-9)).astype(np.float32)
    fc = 350 + 1800 * u ** 1.2
    y = tv_svf(_noise(rng, n), fc, 1.8, "bp") * mod * env * 3.0
    y += lp(_noise(rng, n), 280, 2) * np.clip(mod, 0, 3) * env * 1.4                              # wet body
    # bubbly squelch chirps
    for i in range(int(D * 28)):
        tt = rng.uniform(0, D)
        f0 = rng.uniform(250, 1400)
        tn = _n(0.03)
        tz = np.arange(tn) / SR
        b = np.sin(2 * np.pi * (f0 * tz + 0.5 * f0 * 10 * tz * tz)) * np.exp(-tz / 0.009)
        _add(y, b.astype(np.float32), int(tt * SR), 0.35 * rng.random() * (0.3 + u[min(n - 1, int(tt * SR))]))
    # skin friction / scale rasp
    imp = np.zeros(n, dtype=np.float32)
    pr = (200 + 900 * u ** 1.5) / SR
    h = rng.random(n) < pr
    imp[h] = rng.exponential(1.0, int(h.sum())).astype(np.float32)
    y += resonator(imp, 1100, 700) * env * 1.5
    # slow ominous low swell
    y += np.sin(phase_of(70 + 25 * u)).astype(np.float32) * env * 0.35
    st = pan_sweep(y, rng.uniform(-0.3, 0.1), rng.uniform(-0.1, 0.3))
    return fade(st * np.float32(0.3), _n(0.02), _n(0.12)), 0


def whip_lash(rng, strength=0.8, **kw):
    s = float(np.clip(strength, 0.2, 1.0))
    pre = _n(0.1)
    n = _n(0.9)
    t = tvec(n)
    y = np.zeros(n, dtype=np.float32)
    # pre-whoosh (the arm/whip travelling)
    tw = tvec(pre)
    uw = tw / (pre / SR)
    w = tv_svf(_noise(rng, pre), 900 + 6000 * uw ** 2, 1.4, "bp") * (uw ** 1.5).astype(np.float32) * 2.2
    y[:pre] += w
    h = np.arange(n - pre)
    tt = h / SR
    snap = hp(_noise(rng, len(h)), 1800, 2) * np.exp(-tt / 0.006).astype(np.float32) * 2.4
    snap += (np.sin(2 * np.pi * 4300 * tt) * np.exp(-tt / 0.012)).astype(np.float32) * 0.9
    # N-wave spike
    nw = int(0.0006 * SR)
    snap[:nw] += np.sin(np.pi * np.arange(nw) / nw).astype(np.float32) * 2.5
    snap[nw:2 * nw] -= np.sin(np.pi * np.arange(nw) / nw).astype(np.float32) * 1.3
    # sizzle: electric crackle tail
    sz = np.zeros(len(h), dtype=np.float32)
    hit = rng.random(len(h)) < (900 * np.exp(-tt / 0.22) / SR)
    sz[hit] = rng.exponential(1.0, int(hit.sum())).astype(np.float32)
    sz = resonator(sz, rng.uniform(6200, 8800), 2200) * 2.8
    sz += bp(_noise(rng, len(h)), 5000, 12000, 2) * np.exp(-tt / 0.2).astype(np.float32) * 0.35
    body = lp(_noise(rng, len(h)), 400, 2) * np.exp(-tt / 0.04).astype(np.float32) * 1.4
    y[pre:] += snap + sz * (0.5 + 0.5 * s) + body * s
    y *= 1.0
    st = pan_sweep(y, rng.uniform(-0.3, 0.3), rng.uniform(-0.3, 0.3))
    return fade(st * np.float32(0.2 + 0.16 * s), _n(0.003), _n(0.12)), pre


def whip_anchor(rng, strength=0.8, **kw):
    s = float(np.clip(strength, 0.2, 1.0))
    n = _n(1.1)
    t = tvec(n)
    th = np.sin(phase_of(62 * (1 + 0.9 * np.exp(-t / 0.04)))) * np.exp(-t / 0.2)
    y = th.astype(np.float32) * (0.9 + 0.5 * s)
    y += lp(_noise(rng, n), 800, 2) * _env_ad(n, 0.0004, 0.04) * 1.5
    c, _ = crack(rng, strength=0.4 + 0.3 * s)
    _add(y, c, 0, 0.8)
    # chain-like rattle of loose stone
    _patter(rng, y, 10 + 14 * s, 0.7, 1800, 4800, 0.15, 0.006, 0.03, t0=0.05, skew=1.4)
    # slithering grip scrape
    y += tv_svf(_noise(rng, n), 1500 - 800 * (t / 1.1), 2.0, "bp") * _env_ad(n, 0.01, 0.1) * 0.5
    return fade(y * np.float32(0.3), 0, _n(0.1)), 0
