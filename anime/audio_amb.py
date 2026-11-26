"""Ambience: layered heavy-rain bed (unit level, full length) + level curve from cues, and thunder."""
import numpy as np
from scipy import signal
from .audio_dsp import (SR, N, ns, tvec, lp, hp, bp, resonator, tv_svf, onepole_lp, fade, place, pan_gains,
                        to_stereo, pan_sweep, sub_rng, soft_sat, interp_curve)


def _poisson_positions(rng, rate, n, jitter=True):
    cnt = int(rate * n / SR)
    pos = np.sort(rng.integers(0, n, cnt))
    return pos


def _lowmod(rng, n, hz, depth, floor=0.0):
    """Positive slowly varying modulation (lowpassed noise) with mean ~1."""
    tau = 1.0 / (2 * np.pi * hz)
    w = onepole_lp(rng.standard_normal(n), tau)
    w = w / (np.std(w) + 1e-9)
    return np.maximum(floor, 1.0 + depth * w).astype(np.float32)


def rain_bed(seed=1, n=N):
    """Returns dict of stereo layers (unit level) -> summed (2,n) float32. Everything random-phase, no loops/tiling."""
    rng = sub_rng(seed, "rain")
    L = np.zeros((2, n), dtype=np.float32)

    # 1. dense hiss: three bands, independent per channel
    for c in range(2):
        w = rng.standard_normal(n).astype(np.float32)
        a = bp(w, 700, 2600, 2) * 0.55
        b = bp(w, 2600, 9000, 2) * 0.55
        w2 = rng.standard_normal(n).astype(np.float32)
        d = hp(w2, 9000, 2) * 0.18
        e = lp(rng.standard_normal(n).astype(np.float32), 420, 2) * 0.55       # mass / low roar
        gust = _lowmod(rng, n, 0.25, 0.10, 0.5)
        L[c] += (a + b + d) * gust + e * _lowmod(rng, n, 0.15, 0.15, 0.4)

    # 2. pattering drops on different surfaces (events => resonant filters)
    # 2a concrete pavement ticks
    for c in range(2):
        pos = _poisson_positions(rng, 900, n)
        imp = np.zeros(n, dtype=np.float32)
        imp[pos] = rng.exponential(1.0, len(pos)).astype(np.float32) ** 1.4
        y = resonator(imp, 2600, 1400) * 3.5 + resonator(imp, 5200, 2200) * 2.2
        L[c] += y * 0.9
    # 2b gravel / debris light tinks
    for c in range(2):
        pos = _poisson_positions(rng, 160, n)
        imp = np.zeros(n, dtype=np.float32)
        imp[pos] = rng.exponential(1.0, len(pos)).astype(np.float32) ** 1.6
        L[c] += resonator(imp, 6800, 900) * 4.0
    # 2c metal (barrels, shutters, car roofs): ringing ticks, pan wide
    pos = _poisson_positions(rng, 14, n)
    for p in pos:
        f = rng.uniform(900, 4200)
        ln = int(rng.uniform(0.05, 0.16) * SR)
        if p + ln >= n:
            continue
        t = np.arange(ln) / SR
        ring = np.sin(2 * np.pi * f * t) * np.exp(-t / rng.uniform(0.02, 0.07))
        ring += 0.5 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t / 0.02)
        pan = rng.uniform(-0.95, 0.95)
        gl, gr = pan_gains(pan)
        a = rng.exponential(0.5) ** 1.2 * 0.5
        L[0, p:p + ln] += (ring * a * gl).astype(np.float32)
        L[1, p:p + ln] += (ring * a * gr).astype(np.float32)
    # 2d puddle plops (bubbly chirps), several templates
    tmpl = []
    for f0 in np.geomspace(500, 2600, 14):
        ln = int(0.035 * SR)
        t = np.arange(ln) / SR
        ph = 2 * np.pi * (f0 * t + 0.5 * f0 * 12 * t * t)
        tmpl.append((np.sin(ph) * np.exp(-t / 0.011) * np.minimum(1, t / 0.0015)).astype(np.float32))
    pos = _poisson_positions(rng, 55, n)
    for p in pos:
        tp = tmpl[rng.integers(0, len(tmpl))]
        if p + len(tp) >= n:
            continue
        a = rng.exponential(0.5) ** 1.1 * 0.7
        gl, gr = pan_gains(rng.uniform(-0.9, 0.9))
        L[0, p:p + len(tp)] += tp * np.float32(a * gl)
        L[1, p:p + len(tp)] += tp * np.float32(a * gr)

    # 3. gutter / downpipe trickle (right of image): bubbling stream + hollow pipe resonance
    g = rng.standard_normal(n).astype(np.float32)
    stream = bp(g, 800, 3000, 2) * _lowmod(rng, n, 18.0, 0.8, 0.0) * _lowmod(rng, n, 0.7, 0.25, 0.3)
    pipe = resonator(rng.standard_normal(n).astype(np.float32), 230, 70) * 5.0 * _lowmod(rng, n, 3.0, 0.6, 0.0)
    gut = stream * 0.9 + pipe * 0.55
    gl, gr = pan_gains(0.55)
    L[0] += gut * np.float32(gl * 0.85)
    L[1] += gut * np.float32(gr * 0.85)
    # 4. water running in cracks (left): lower, narrower, slow gurgle
    g = rng.standard_normal(n).astype(np.float32)
    run = bp(g, 280, 1300, 2) * _lowmod(rng, n, 5.0, 0.7, 0.0) * _lowmod(rng, n, 0.4, 0.3, 0.3)
    spark = hp(rng.standard_normal(n).astype(np.float32), 4500, 2) * _lowmod(rng, n, 25.0, 1.0, 0.0) * 0.25
    gl, gr = pan_gains(-0.5)
    L[0] += (run * 0.8 + spark) * np.float32(gl * 0.8)
    L[1] += (run * 0.8 + spark) * np.float32(gr * 0.8)
    # normalise so that unit level ~ -23 dBFS rms
    r = np.sqrt(np.mean(L.astype(np.float64) ** 2))
    L *= np.float32(0.070 / r)
    return L


def rain_level_curve(cues, n=N, silences=None):
    """Per-sample gain curve for rain from `rain` cues (level glides over cue 'fade' or 0.8 s) and silence cues.
    Returns (gain (n,), mask (n,)) where mask is the hard digital-silence mask."""
    rc = sorted([c for c in cues if c["kind"] == "rain"], key=lambda c: c["t"])
    pts = []
    cur = rc[0]["level"] if rc else 0.7
    pts.append((0.0, cur))
    for c in rc:
        fd = c.get("fade", 0.9)
        pts.append((c["t"], cur))
        pts.append((c["t"] + fd, c["level"]))
        cur = c["level"]
    pts.append((n / SR + 1, cur))
    t = np.arange(n) / SR
    pts = sorted(pts, key=lambda p: p[0])
    xs = np.array([p[0] for p in pts]); ys = np.array([p[1] for p in pts])
    lev = np.interp(t, xs, ys)
    gain = lev ** 1.6 * 1.55
    mask = np.ones(n)
    for (a, b, keep) in (silences or []):
        if keep:
            # ducks slightly (the hush) but rain stays
            seg = slice(ns(a), ns(b))
            ramp = np.ones(ns(b) - ns(a))
            gain[seg] *= 0.80
        else:
            mask[ns(a):ns(b)] = 0.0
    return gain.astype(np.float32), mask.astype(np.float32)


def silence_windows(cues):
    """[(t_start, t_end, keep_rain)] derived from `silence` cues. A non-keep_rain silence ends at the next rain cue."""
    out = []
    rains = sorted(c["t"] for c in cues if c["kind"] == "rain")
    for c in cues:
        if c["kind"] != "silence":
            continue
        a = c["t"]
        b = a + c.get("dur", 1.0)
        keep = bool(c.get("keep_rain", True))
        if not keep:
            nxt = [r for r in rains if a < r <= b + 1e-6]
            if nxt:
                b = nxt[0]
        out.append((a, b, keep))
    return out


# ---------------------------------------------------------------- thunder
def thunder(rng, dist=0.5, dur=None, level=1.0):
    """Stereo thunder clip; onset (crack / first swell) at sample 0. dist 0 = overhead, 1 = very far."""
    d = float(np.clip(dist, 0, 1))
    D = dur or (3.0 + 7.5 * d + 1.5)
    n = int(D * SR)
    t = tvec(n)
    # rumble body: sum of decaying "rolls"
    atk = 0.012 + 0.45 * d ** 1.3
    env = np.minimum(1.0, t / atk) * np.exp(-t / (1.4 + 3.2 * d))
    rolls = np.zeros(n)
    for i in range(int(rng.integers(5, 10))):
        t0 = rng.uniform(0.15, D * 0.55)
        a = rng.uniform(0.25, 0.8) * (0.9 ** i)
        tau = rng.uniform(0.4, 1.4 + 1.5 * d)
        rise = rng.uniform(0.05, 0.3)
        e = np.where(t >= t0, np.minimum(1.0, (t - t0) / rise) * np.exp(-(t - t0) / tau), 0.0)
        rolls += a * e
    env = env * (0.55 + rolls * 0.9)
    env = np.minimum(env, 1.6)
    out = np.zeros((2, n), dtype=np.float32)
    fc0 = 160 + 1100 * (1 - d) ** 1.2
    fc = 55 + (fc0 - 55) * np.exp(-t / (1.0 + 1.6 * d)) * (0.5 + 0.5 * np.clip(env / 1.2, 0, 1))
    for c in range(2):
        w = rng.standard_normal(n).astype(np.float32)
        y = tv_svf(w, fc, 0.6, "lp")
        y = tv_svf(y, fc * 1.3, 0.6, "lp")
        y = y / (np.std(y) + 1e-6)
        y = y * env.astype(np.float32)
        # sub component
        sub = np.sin(2 * np.pi * np.cumsum(38 + 18 * rng.random() + 6 * np.sin(2 * np.pi * 0.7 * t)) / SR) * env * 0.6
        out[c] = y * 0.55 + sub.astype(np.float32) * 0.35
    # stereo movement
    p0, p1 = rng.uniform(-0.6, 0.6), rng.uniform(-0.6, 0.6)
    sweep = np.linspace(p0, p1, n)
    gl, gr = pan_gains(sweep)
    wide = 0.5 + 0.5 * d
    m = (out[0] + out[1]) * 0.5
    out[0] = m * (1 - wide) * gl.astype(np.float32) * 1.4 + out[0] * wide
    out[1] = m * (1 - wide) * gr.astype(np.float32) * 1.4 + out[1] * wide
    # crack onset (strong when near)
    cw = (1 - d) ** 1.6
    if cw > 0.02:
        nc = int(0.9 * SR)
        tc = tvec(nc)
        burst = rng.standard_normal(nc).astype(np.float32)
        crk = bp(burst, 700, 7000, 2) * np.exp(-tc / 0.03).astype(np.float32) * np.minimum(1, tc / 0.0004).astype(np.float32)
        # jagged channel: random crackle impulses with decaying density
        cnt = int(160 * (0.4 + (1 - d)))
        pos = (np.abs(rng.standard_normal(cnt)) * 0.12 * SR).astype(int)
        pos = pos[pos < nc - 1]
        imp = np.zeros(nc, dtype=np.float32)
        imp[pos] = rng.exponential(1.0, len(pos)).astype(np.float32)
        crk += resonator(imp, 2200, 1500) * 2.0 * np.exp(-tc / 0.18).astype(np.float32)
        low = lp(rng.standard_normal(nc).astype(np.float32), 300, 2) * np.exp(-tc / 0.12).astype(np.float32) * 1.8
        crk = (crk * 1.2 + low) * np.float32(cw * 1.3)
        gl, gr = pan_gains(rng.uniform(-0.3, 0.3))
        out[0, :nc] += crk * np.float32(gl * 1.41)
        out[1, :nc] += crk * np.float32(gr * 1.41)
    # far thunder: gentle lowpass of everything
    if d > 0.3:
        out = lp(out, 2500 - 1800 * d, 2)
    out *= np.float32(level * (0.9 - 0.5 * d))
    # protect against pops at the start of far thunder
    out = fade(out, int(0.001 * SR), int(0.15 * SR))
    return out
