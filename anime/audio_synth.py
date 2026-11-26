"""Original instrument synthesis (piano, music box, strings, brass, choir, drums, risers). No samples."""
import numpy as np
from .audio_dsp import (SR, mtof, tvec, lp, hp, bp, resonator, tv_svf, tv_res, saw, phase_of, expenv,
                        fade, soft_sat, onepole_lp, interp_curve)
from scipy import signal


def _ramp_env(n, attack, release, curve=1.0):
    t = tvec(n)
    e = np.minimum(1.0, t / max(attack, 1e-4)) ** curve
    r = np.minimum(1.0, (n / SR - t) / max(release, 1e-4)) ** 1.0
    return (e * np.clip(r, 0, 1)).astype(np.float32)


# ------------------------------------------------------------------ piano (felt, slightly detuned, dark)
def piano(midi, dur, vel, rng, felt=1.0, detune=0.5):
    f0 = float(mtof(midi))
    n = int(dur * SR)
    t = tvec(n)
    B = float(np.clip(2e-4 * (f0 / 200.0) ** 1.5, 3e-5, 4e-3))
    K = int(min(20, 9500 // f0))
    T0 = float(np.clip(9.0 * (110.0 / f0) ** 0.7, 0.9, 16.0))
    y = np.zeros(n, dtype=np.float64)
    tilt = 0.20 * felt * (1.2 - vel)
    for k in range(1, K + 1):
        fk = k * f0 * np.sqrt(1 + B * k * k)
        comb = abs(np.sin(np.pi * k * 0.13)) + 0.18
        a = comb * k ** -0.85 * np.exp(-tilt * (k - 1))
        tau = T0 / (1 + 0.55 * (k - 1) ** 0.9)
        env = 0.7 * np.exp(-t / tau) + 0.3 * np.exp(-t / (3.5 * tau))
        for s in range(2):
            fs = fk * (1 + (s - 0.5) * 2 * detune * 1.2e-3 * (0.5 + rng.random()))
            ph = rng.random() * 2 * np.pi
            y += a * 0.5 * env * np.sin(2 * np.pi * fs * t + ph)
    y = y.astype(np.float32)
    # hammer / felt thump
    nt = int(0.03 * SR)
    th = rng.standard_normal(nt).astype(np.float32)
    th = lp(th, min(1800.0, 4 * f0 + 300), 2) * np.exp(-np.arange(nt) / (0.006 * SR)).astype(np.float32)
    y[:nt] += th * (0.25 * vel * (f0 < 400) + 0.08 * vel)
    y = lp(y, 1800 + 5200 * vel * (1.0 - 0.45 * min(felt, 1.5)), 2)
    y *= np.minimum(1.0, t / 0.0015).astype(np.float32)
    y = peak_scale(y, 0.55 * vel ** 1.3)
    return fade(y, 0, int(0.004 * SR))


def peak_scale(y, peak):
    m = float(np.max(np.abs(y))) + 1e-9
    return y * np.float32(peak / m)


# ------------------------------------------------------------------ music box / tine (detuned, creepy)
def musicbox(midi, dur, vel, rng, detune_cents=0.0, wow=True):
    f0 = float(mtof(midi)) * 2 ** (detune_cents / 1200.0)
    n = int(dur * SR)
    t = tvec(n)
    ratios = [1.0, 2.756, 5.404, 8.933]
    amps = [1.0, 0.42, 0.20, 0.09]
    taus = [1.7, 0.55, 0.22, 0.10]
    sag = 1 - 0.0045 * (1 - np.exp(-t / 0.5))                     # slight pitch sag
    if wow:
        sag = sag * (1 + 0.0035 * np.sin(2 * np.pi * (0.8 + rng.random() * 0.5) * t + rng.random() * 6))
    y = np.zeros(n, dtype=np.float64)
    for r, a, tau in zip(ratios, amps, taus):
        if f0 * r > 16000:
            continue
        ph = np.cumsum(f0 * r * sag) / SR * 2 * np.pi + rng.random() * 6
        y += a * np.exp(-t / (tau * (0.6 + 0.4 * 880.0 / max(f0, 220)) * (1 + 0.5 * vel))) * np.sin(ph)
    y = y.astype(np.float32)
    nc = int(0.004 * SR)
    ck = bp(rng.standard_normal(nc).astype(np.float32), 4500, 9000, 2) * np.hanning(nc).astype(np.float32)
    y[:nc] += ck * 0.35
    return fade(peak_scale(y, 0.5 * vel), 0, int(0.003 * SR))


# ------------------------------------------------------------------ bowed strings (cello/bass ensemble)
def bowed(midi, dur, vel, rng, attack=0.35, release=0.4, vib=(5.3, 0.005, 0.7), bright=1.0, voices=3,
          spread=9.0, bow=0.05, env=None, trem=None, glide=None, cutoff=None):
    """env: optional amplitude curve (n,), trem: (rate_hz, depth 0..1). glide: pitch curve in semitones (n,)."""
    f0 = float(mtof(midi))
    n = int(dur * SR)
    t = tvec(n)
    vr, vd, vdelay = vib
    vibr = vd * np.sin(2 * np.pi * (vr + 0.3 * rng.standard_normal()) * t + rng.random() * 6) * np.clip((t - vdelay) / 0.8, 0, 1)
    jit = onepole_lp(rng.standard_normal(n), 0.05) * 0.0012 * np.sqrt(0.05 * SR) * 0.35
    f = f0 * (1 + vibr + jit)
    if glide is not None:
        f = f * 2 ** (np.asarray(glide) / 12.0)
    y = np.zeros(n, dtype=np.float32)
    for v in range(voices):
        cents = (v - (voices - 1) / 2) * spread + rng.standard_normal() * 1.5
        y += saw(f * 2 ** (cents / 1200.0), rng.random())
    y /= voices
    fc = cutoff if cutoff is not None else min(f0 * 7.0 * bright + 400.0, 9000.0)
    y = lp(y, fc, 2)
    if bow > 0:
        nz = bp(rng.standard_normal(n).astype(np.float32), 900, 3800, 2)
        y += nz * bow
    if trem is not None:
        rate, depth = trem
        rj = rate * (1 + 0.08 * onepole_lp(rng.standard_normal(n), 0.1) * np.sqrt(0.1 * SR))
        y *= (1 - depth * 0.5 * (1 + np.sin(phase_of(rj)))).astype(np.float32)
    e = _ramp_env(n, attack, release) if env is None else env.astype(np.float32)
    return (y * e * np.float32(vel)).astype(np.float32)


def harmonic_tone(midi, dur, vel, rng, attack=0.3, release=0.6, env=None):
    """Flautando / natural harmonic: pure-ish, airy."""
    f0 = float(mtof(midi))
    n = int(dur * SR)
    t = tvec(n)
    f = f0 * (1 + 0.003 * np.sin(2 * np.pi * 5.0 * t + rng.random() * 6))
    ph = phase_of(f)
    y = np.sin(ph) + 0.25 * np.sin(2 * ph) + 0.06 * np.sin(3 * ph)
    y = y.astype(np.float32) + bp(rng.standard_normal(n).astype(np.float32), f0 * 0.9, f0 * 1.25, 2) * 0.8
    e = _ramp_env(n, attack, release) if env is None else env
    return (y * e * np.float32(vel * 0.5)).astype(np.float32)


# ------------------------------------------------------------------ brass-like synth
def brass(midi, dur, vel, rng, attack=0.025, release=0.09, bright=1.0, sub=0.35, vib=0.0, hold_decay=None):
    f0 = float(mtof(midi))
    n = int(dur * SR)
    t = tvec(n)
    f = f0 * (1 + vib * np.sin(2 * np.pi * 5.5 * t) * np.clip((t - 0.2) / 0.5, 0, 1))
    y = np.zeros(n, dtype=np.float32)
    for c in (-7, 0, 7):
        y += saw(f * 2 ** ((c + rng.standard_normal() * 1.2) / 1200.0), rng.random())
    y /= 3.0
    y += sub * saw(f * 0.5, rng.random())
    fc = f0 * (2.4 + 9.0 * vel * bright * (1 - np.exp(-t / 0.045)) * (0.38 + 0.62 * np.exp(-t / 0.7)))
    y = tv_svf(y, np.minimum(fc, 9500), 1.1, "lp")
    y = soft_sat(y * 1.6, 1.3)
    e = _ramp_env(n, attack, release)
    if hold_decay is not None:
        e = e * np.exp(-t / hold_decay).astype(np.float32)
    return (y * e * np.float32(vel * 0.6)).astype(np.float32)


# ------------------------------------------------------------------ choir "ah" (formant synthesis, original)
_VOWELS = {
    "a": [(800, 90, 1.0), (1150, 100, 0.55), (2900, 130, 0.16), (3900, 150, 0.08)],
    "o": [(450, 70, 1.0), (800, 80, 0.45), (2830, 120, 0.1), (3600, 140, 0.05)],
    "u": [(330, 60, 1.0), (730, 70, 0.22), (2500, 120, 0.05)],
    "e": [(500, 80, 1.0), (1750, 100, 0.4), (2600, 120, 0.2), (3500, 140, 0.08)],
}


def choir_voice(midi, dur, vel, rng, vowel="a", attack=0.5, release=0.6, env=None, vibrato=0.006, vow2=None):
    f0 = float(mtof(midi))
    n = int(dur * SR)
    t = tvec(n)
    vr = 5.2 + rng.random() * 0.8
    vibc = vibrato * np.sin(2 * np.pi * vr * t + rng.random() * 6) * np.clip((t - 0.3) / 0.7, 0, 1)
    jit = onepole_lp(rng.standard_normal(n), 0.04) * 0.0025
    f = f0 * (1 + vibc + jit)
    src = saw(f, rng.random())
    src = onepole_lp(src, 1.0 / (2 * np.pi * 2800.0)).astype(np.float32)
    src += 0.06 * rng.standard_normal(n).astype(np.float32) * 0.5          # breath
    sc = 1.0 if f0 < 330 else (1.0 + 0.0015 * (f0 - 330))
    forms = _VOWELS[vowel]
    y = np.zeros(n, dtype=np.float32)
    for (F, bw, a) in forms:
        y += resonator(src, min(F * sc, 7000), bw) * a
    if vow2 is not None:                       # morph towards a second vowel
        y2 = np.zeros(n, dtype=np.float32)
        for (F, bw, a) in _VOWELS[vow2]:
            y2 += resonator(src, min(F * sc, 7000), bw) * a
        m = np.linspace(0, 1, n).astype(np.float32)
        y = y * (1 - m) + y2 * m
    e = _ramp_env(n, attack, release) if env is None else env
    return (y * e * np.float32(vel * 0.9)).astype(np.float32)


# ------------------------------------------------------------------ drums & percussion
def taiko(f=58.0, dur=1.8, vel=1.0, rng=None, tone=1.0):
    rng = rng or np.random.default_rng(1)
    n = int(dur * SR)
    t = tvec(n)
    fr = f * (1 + 1.5 * np.exp(-t / 0.03))
    body = np.sin(phase_of(fr)) * np.exp(-t / (0.35 * tone + 0.05)).astype(np.float32) * 1.0
    m2 = np.sin(phase_of(fr * 1.59)) * np.exp(-t / 0.09) * 0.35
    low = np.sin(phase_of(fr * 0.5)) * np.exp(-t / 0.5) * 0.4
    nz = bp(rng.standard_normal(n).astype(np.float32), 700, 3600, 2) * np.exp(-t / 0.014).astype(np.float32) * 0.9
    nz2 = bp(rng.standard_normal(n).astype(np.float32), 120, 500, 2) * np.exp(-t / 0.06).astype(np.float32) * 0.6
    y = (body + m2 + low).astype(np.float32) + nz + nz2
    y *= np.minimum(1.0, t / 0.0007).astype(np.float32)
    return fade(soft_sat(y * 0.9, 1.2) * np.float32(vel * 0.8), 0, int(0.01 * SR))


def tom(f=110.0, dur=0.6, vel=1.0, rng=None):
    rng = rng or np.random.default_rng(2)
    n = int(dur * SR)
    t = tvec(n)
    fr = f * (1 + 0.9 * np.exp(-t / 0.025))
    y = np.sin(phase_of(fr)) * np.exp(-t / 0.16) + 0.3 * np.sin(phase_of(fr * 1.5)) * np.exp(-t / 0.06)
    y = y.astype(np.float32) + bp(rng.standard_normal(n).astype(np.float32), 1000, 4500, 2) * np.exp(-t / 0.01).astype(np.float32) * 0.6
    return fade(y * np.float32(vel * 0.7), 0, int(0.008 * SR))


def anvil(rng, vel=1.0, dur=0.9, f=420.0):
    n = int(dur * SR)
    t = tvec(n)
    y = np.zeros(n, dtype=np.float64)
    for r, a, tau in [(1, 1, 0.45), (2.32, 0.7, 0.3), (3.87, 0.5, 0.2), (5.43, 0.4, 0.14), (7.9, 0.25, 0.08)]:
        ff = f * r * (1 + 0.01 * rng.standard_normal())
        y += a * np.exp(-t / tau) * np.sin(2 * np.pi * ff * t + rng.random() * 6)
    y = y.astype(np.float32) + hp(rng.standard_normal(n).astype(np.float32), 3000, 2) * np.exp(-t / 0.008).astype(np.float32) * 0.8
    return fade(y * np.float32(0.3 * vel), 0, int(0.01 * SR))


def shaker(rng, vel=1.0, dur=0.07):
    n = int(dur * SR)
    t = tvec(n)
    y = bp(rng.standard_normal(n).astype(np.float32), 5500, 12500, 2) * (np.minimum(1, t / 0.006) * np.exp(-t / 0.02)).astype(np.float32)
    return y * np.float32(0.3 * vel)


def snare(rng, vel=1.0, dur=0.3):
    n = int(dur * SR)
    t = tvec(n)
    tone = np.sin(phase_of(190 * (1 + 0.3 * np.exp(-t / 0.02)))) * np.exp(-t / 0.05)
    nz = bp(rng.standard_normal(n).astype(np.float32), 1500, 9000, 2) * np.exp(-t / 0.09).astype(np.float32)
    y = tone.astype(np.float32) * 0.6 + nz * 0.9
    return fade(y * np.float32(vel * 0.5), 0, int(0.01 * SR))


def cymbal(rng, dur=3.0, vel=1.0, bright=1.0):
    n = int(dur * SR)
    t = tvec(n)
    w = rng.standard_normal(n).astype(np.float32)
    y = bp(w, 3000, 14000, 2) * np.exp(-t / (0.8 * dur / 3 + 0.2)).astype(np.float32)
    y += bp(rng.standard_normal(n).astype(np.float32), 700, 3000, 2) * np.exp(-t / 0.5).astype(np.float32) * 0.5
    return fade(y * np.float32(0.35 * vel), int(0.002 * SR), int(0.02 * SR))


def sub_boom(dur=3.0, f=48.0, vel=1.0, rng=None, tau=0.9):
    n = int(dur * SR)
    t = tvec(n)
    fr = f * (1 + 1.2 * np.exp(-t / 0.08))
    y = np.sin(phase_of(fr)) * np.exp(-t / tau)
    y += 0.4 * np.sin(phase_of(fr * 0.5)) * np.exp(-t / (tau * 1.2))
    y *= np.minimum(1.0, t / 0.002)
    return fade(y.astype(np.float32) * np.float32(vel), 0, int(0.02 * SR))


def noise_riser(rng, dur, f0, f1, vel=1.0, q0=1.5, curve=2.0, release=0.03):
    n = int(dur * SR)
    t = tvec(n)
    w = rng.standard_normal(n).astype(np.float32)
    fc = f0 * (f1 / f0) ** (t / dur)
    y = tv_svf(w, fc, q0, "bp")
    amp = (t / dur) ** curve
    y = y * amp.astype(np.float32)
    y = y / (np.std(y) + 1e-6) * 0.3
    return fade(y * np.float32(vel), int(0.01 * SR), int(release * SR))


def shepard(rng, dur, f_lo=40.0, octaves=7, rate_oct_per_s=1.5, vel=1.0, nlayers=7, amp_curve=None, down=False):
    """Shepard-Risset glissando (sines + 2nd partial), seamless rising (or falling) tension riser."""
    n = int(dur * SR)
    t = tvec(n)
    y = np.zeros(n, dtype=np.float64)
    sgn = -1.0 if down else 1.0
    for k in range(nlayers):
        pos = (k + sgn * rate_oct_per_s * t) % nlayers            # octave position 0..nlayers
        f = f_lo * 2.0 ** (pos * octaves / nlayers)
        centre = nlayers / 2.0
        a = np.exp(-0.5 * ((pos - centre) / (nlayers * 0.20)) ** 2)
        ph = np.cumsum(f) / SR * 2 * np.pi
        y += a * (np.sin(ph) + 0.35 * np.sin(2 * ph + 0.7))
    y = y.astype(np.float32)
    y = y / (np.max(np.abs(y)) + 1e-9)
    if amp_curve is not None:
        y *= amp_curve.astype(np.float32)
    return (y * np.float32(vel)).astype(np.float32)
