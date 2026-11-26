"""Original synthetic voice material: whispered 'Izuku...' (source-filter, no TTS, no real voice) and breaths / exertion.
Whisper = breathy noise excitation + time-varying formant resonators (+ tiny creaky voiced pulses)."""
import numpy as np
from scipy import signal
from .audio_dsp import (SR, tvec, lp, hp, bp, resonator, tv_res, tv_svf, onepole_lp, fade, phase_of, saw, interp_curve,
                        soft_sat)


def _n(x):
    return int(x * SR)


def _kf(points, n, col):
    """Interpolate keyframes [(t, v1, v2, ...)] column col over n samples (smoothed for coarticulation)."""
    pts = np.array(points, dtype=np.float64)
    t = np.arange(n) / SR
    y = np.interp(t, pts[:, 0], pts[:, col])
    k = int(0.012 * SR)
    return np.convolve(y, np.ones(k) / k, mode="same")


def _pulses(rng, n, f0_curve, creak=0.35, jitter=0.07):
    """Glottal-ish pulse train with irregular (creaky) periods; returns filtered mono."""
    out = np.zeros(n, dtype=np.float32)
    i = 0.0
    while i < n - 1:
        f = f0_curve[int(i)]
        per = SR / max(f, 40.0)
        per *= 1 + jitter * rng.standard_normal()
        if rng.random() < creak * 0.25:                # occasional period doubling = creak
            per *= rng.uniform(1.6, 2.2)
        out[int(i)] = rng.uniform(0.6, 1.0)
        i += max(per, 20)
    # glottal flow-ish shaping: two-pole lowpass of the pulses
    out = signal.lfilter([1.0], [1, -1.6, 0.68], out).astype(np.float32)
    return out


def voice_izuku(rng, excited=1.0):
    """Whispered 'I-zu-ku...' ~0.95 s + breathy trail. Close-mic, playful. Returns mono (peak ~0.9)."""
    D = 1.45
    n = _n(D)
    t = tvec(n)
    # ---- timeline (seconds)
    tl = dict(i0=0.05, i1=0.215, z0=0.215, z1=0.335, u0=0.335, u1=0.50, kc0=0.50, kb=0.585, ka1=0.64, u2a=0.60, u2b=0.86)
    sp = 1.0 / (0.92 + 0.08 * excited)               # slight speed-up when excited
    # ---- formant tracks (F1, F2, F3)
    kf = [(0.00, 420, 1750, 2700), (0.06, 300, 2350, 3150), (0.20, 290, 2380, 3200), (0.34, 340, 1500, 2500),
          (0.42, 310, 880, 2250), (0.50, 330, 1000, 2300), (0.56, 380, 1650, 2150), (0.605, 420, 1450, 2300),
          (0.68, 330, 920, 2250), (0.86, 350, 1000, 2350), (1.0, 500, 1200, 2500), (1.45, 500, 1200, 2500)]
    F1, F2, F3 = _kf(kf, n, 1), _kf(kf, n, 2), _kf(kf, n, 3)
    # ---- amplitude of vowel excitation per phoneme (smooth rect pieces)
    def blk(a, b, ra=0.012, rb=0.02, g=1.0):
        up = np.clip((t - a) / ra, 0, 1)
        dn = np.clip((b - t) / rb, 0, 1)
        return g * np.minimum(up, dn)
    vow = (blk(0.045, 0.235, 0.012, 0.03, 0.62) + blk(0.33, 0.51, 0.03, 0.03, 0.95)
           + blk(0.615, 0.95, 0.01, 0.2, 1.0))
    vow *= (0.9 + 0.1 * onepole_lp(rng.standard_normal(n), 0.01) * 6)
    asp = blk(0.585, 0.665, 0.002, 0.06, 0.9) * np.exp(-np.maximum(t - 0.59, 0) / 0.04)    # /k/ aspiration
    # ---- whisper source: noise (breathy) through parallel formants
    src = rng.standard_normal(n).astype(np.float32)
    bw = (110.0, 150.0, 220.0)
    y = tv_res(src, F1, bw[0]) * 2.0 + tv_res(src, F2, bw[1]) * 2.4 + tv_res(src, F3, bw[2]) * 1.6
    y += tv_res(src, np.full(n, 4100.0), 350.0) * 0.7
    y = y * (vow + asp * 1.3).astype(np.float32)
    # ---- tiny voiced creaky component (pitched whisper) with playful lilt
    f0c = interp_curve([(0, 250), (0.3, 255), (0.36, 280), (0.55, 300), (0.62, 330), (0.78, 400), (0.95, 430), (1.45, 360)], n)
    pu = _pulses(rng, n, f0c, creak=0.6)
    pv = tv_res(pu, F1, 90.0) * 1.2 + tv_res(pu, F2, 120.0) * 1.0 + tv_res(pu, F3, 180.0) * 0.5
    pv_env = blk(0.05, 0.2, 0.02, 0.05, 0.4) + blk(0.34, 0.5, 0.03, 0.04, 0.55) + blk(0.62, 0.92, 0.015, 0.2, 0.9)
    y += pv * pv_env.astype(np.float32) * 0.22
    # ---- /z/ : sibilant noise + faint buzz
    zn = tv_svf(rng.standard_normal(n).astype(np.float32), 6400, 1.8, "bp") * 1.6 + hp(rng.standard_normal(n).astype(np.float32), 4200, 2) * 0.7
    zenv = blk(0.205, 0.34, 0.025, 0.035, 0.62)
    zb = np.sin(phase_of(np.full(n, 232.0))).astype(np.float32) * blk(0.215, 0.33, 0.02, 0.02, 1.0).astype(np.float32)
    y += zn * zenv.astype(np.float32) * 0.9 + lp(zb, 900, 2) * 0.05
    # ---- /k/ closure burst
    kb_i = int(0.585 * SR)
    nb = _n(0.02)
    burst = bp(rng.standard_normal(nb).astype(np.float32), 1100, 3600, 2) * np.exp(-np.arange(nb) / (0.0035 * SR)).astype(np.float32)
    y[kb_i:kb_i + nb] += burst * 1.7
    # ---- soft lip/tongue click pre-attack and breath in/out
    nk = _n(0.012)
    y[_n(0.03):_n(0.03) + nk] += bp(rng.standard_normal(nk).astype(np.float32), 1500, 5000, 2) * np.hanning(nk).astype(np.float32) * 0.15
    inh = bp(rng.standard_normal(n).astype(np.float32), 500, 3500, 2) * blk(0.0, 0.05, 0.02, 0.012, 0.22)
    trail = bp(rng.standard_normal(n).astype(np.float32), 700, 4200, 2) * (blk(0.84, 1.3, 0.04, 0.35, 0.36)) * \
        (0.7 + 0.3 * np.sin(2 * np.pi * 7.5 * t))                                   # breathy "hh" with tiny giggle wobble
    y += inh + trail.astype(np.float32)
    # ---- close-mic proximity: low shelf-ish boost + mild presence
    y = y + lp(y, 260, 2) * 0.55
    y = y + bp(y, 2500, 5500, 2) * 0.25
    y = fade(y, _n(0.002), _n(0.05))
    y = soft_sat(y / (np.max(np.abs(y)) + 1e-9) * 0.9, 1.15) * 0.9
    return y.astype(np.float32)


# ------------------------------------------------------------------ breaths
def _mouth_noise(rng, n, F, bwm=1.0):
    w = rng.standard_normal(n).astype(np.float32)
    y = np.zeros(n, dtype=np.float32)
    for (f, bw, a) in F:
        y += resonator(w, f, bw * bwm) * a
    return y


def breath(rng, who="deku", heavy=0.5, **kw):
    """Inhale + exhale (+ voiced grunt / giggle). Returns (clip mono, 0)."""
    h = float(np.clip(heavy, 0, 1))
    deku = who == "deku"
    if deku:
        d_in = 0.35 + 0.45 * h
        d_out = 0.55 + 0.75 * h
        gap = 0.08
        F = [(650, 110, 1.0), (1080, 140, 0.7), (2400, 300, 0.25), (3300, 400, 0.12)]
    else:
        d_in = 0.18 + 0.22 * h
        d_out = 0.3 + 0.5 * h
        gap = 0.05
        F = [(800, 130, 1.0), (1500, 180, 0.6), (2900, 350, 0.3), (4200, 500, 0.2)]
    D = d_in + gap + d_out + 0.3
    n = _n(D)
    t = tvec(n)
    # inhale: rising band-limited air, slightly nasal rasp
    ei = np.clip(t / d_in, 0, 1) ** 1.5 * (t < d_in) * np.clip((d_in - t) / 0.04, 0, 1)
    ei += 0.0
    air = _mouth_noise(rng, n, F)
    y = air * ei.astype(np.float32) * (0.7 if deku else 0.5)
    # exhale
    t0 = d_in + gap
    u = np.clip((t - t0) / d_out, 0, 1)
    eo = (t >= t0) * np.minimum(1.0, (t - t0) / 0.03) * (1 - u) ** 1.4 * (t < t0 + d_out)
    air2 = _mouth_noise(rng, n, [(f * 0.92, bw, a) for (f, bw, a) in F])
    y += air2 * eo.astype(np.float32) * (1.0 if deku else 0.7)
    # rasp / phlegm (heavy)
    rasp = lp(rng.standard_normal(n).astype(np.float32), 900 if deku else 1600, 2) * (0.5 + 0.5 * np.sin(2 * np.pi * rng.uniform(22, 40) * t))
    y += rasp.astype(np.float32) * (eo + 0.5 * ei).astype(np.float32) * (0.5 * h + 0.1) * (1.0 if deku else 0.4)
    # voiced grunt at the end of the exhale
    if deku and h > 0.35:
        gd = 0.18 + 0.3 * h
        g0 = t0 + d_out * (0.2 + 0.2 * rng.random())
        f0c = 105 * (1 - 0.25 * np.clip((t - g0) / gd, 0, 1)) * (1 + 0.04 * np.sin(2 * np.pi * 6 * t))
        gp = saw(f0c, 0.0)
        gp = lp(gp, 1100, 2)
        gv = resonator(gp, 620, 120) * 1.0 + resonator(gp, 1050, 160) * 0.6 + resonator(gp, 2300, 300) * 0.2
        gv *= (np.clip((t - g0) / 0.03, 0, 1) * np.clip((g0 + gd - t) / 0.08, 0, 1)).astype(np.float32)
        y += gv * (0.5 + 0.7 * h) * 0.9
    if (not deku) and h <= 0.35:
        # giggly exhalation: 3 breathy puffs with a voiced squeak
        for k in range(3):
            tk = t0 + 0.04 + k * rng.uniform(0.095, 0.125)
            nk = _n(0.07)
            tt = np.arange(nk) / SR
            f0 = rng.uniform(420, 560) * (1 + 0.1 * k)
            v = np.sin(2 * np.pi * f0 * tt * (1 + 0.1 * np.exp(-tt / 0.02))) * np.exp(-tt / 0.03) * 0.25
            v = v.astype(np.float32) * np.float32(0.6)
            hh = _mouth_noise(rng, nk, F) * (np.exp(-tt / 0.035)).astype(np.float32) * 0.9
            seg = (hh + resonator(v, 1100, 250) * 1.5)
            i0 = int(tk * SR)
            if i0 + nk < n:
                y[i0:i0 + nk] += seg.astype(np.float32) * (0.9 - 0.2 * k)
    if (not deku) and h > 0.35:
        # panting: 2 quick extra puffs + shaky voiced sigh
        for k in range(2):
            tk = t0 + d_out * (0.5 + 0.28 * k)
            nk = _n(0.15)
            tt = np.arange(nk) / SR
            hh = _mouth_noise(rng, nk, F) * np.exp(-tt / 0.06).astype(np.float32) * np.minimum(1, tt / 0.01).astype(np.float32)
            i0 = int(tk * SR)
            if i0 + nk < n:
                y[i0:i0 + nk] += hh * 0.8
        gd = 0.28
        g0 = t0 + d_out * 0.3
        f0c = 330 * (1 + 0.05 * np.sin(2 * np.pi * 9 * t)) * (1 - 0.18 * np.clip((t - g0) / gd, 0, 1))
        gp = lp(saw(f0c, 0.0), 2500, 2)
        gv = resonator(gp, 780, 150) + 0.5 * resonator(gp, 1400, 200)
        gv *= (np.clip((t - g0) / 0.04, 0, 1) * np.clip((g0 + gd - t) / 0.1, 0, 1)).astype(np.float32)
        y += gv * 0.22 * h
    # close mic proximity
    y += lp(y, 220, 2) * 0.35
    y = fade(y, _n(0.01), _n(0.12))
    pk = np.max(np.abs(y)) + 1e-9
    y = y / pk * (0.55 + 0.4 * h) * (1.0 if deku else 0.75)
    return y.astype(np.float32), 0
