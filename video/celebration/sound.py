# Procedural sound design for the piece, cut to the same timeline as celebration.js.
# Everything is synthesised (no samples): camera flashes, floodlights striking on, whoosh, impacts,
# a crowd that goes under water when time slows down, a riser into the final hit.
# Usage: python3 sound.py out.wav
import sys
import numpy as np
from scipy import signal

SR, DUR = 48000, 5.0
N = int(SR * DUR)
t = np.arange(N) / SR
rng = np.random.default_rng(11)
T = dict(f1=0.10, f2=0.32, f3=0.54, on=0.80, hit=1.06, slow=1.66, beat=2.30, punch=3.25, cut=3.95)
mix = np.zeros((N, 2))


def bp(x, lo, hi, order=2):
    return signal.sosfilt(signal.butter(order, [lo, hi], btype='band', fs=SR, output='sos'), x)
def lp(x, f, order=2):
    return signal.sosfilt(signal.butter(order, f, btype='low', fs=SR, output='sos'), x)
def hp(x, f, order=2):
    return signal.sosfilt(signal.butter(order, f, btype='high', fs=SR, output='sos'), x)
def env(t0, attack, decay):
    x = t - t0
    return np.where(x < 0, 0, np.minimum(x / max(attack, 1e-5), 1) * np.exp(-np.maximum(x - attack, 0) / decay))
def add(x, gain=1.0, pan=0.0):
    l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    mix[:, 0] += x * gain * l; mix[:, 1] += x * gain * r
def sweep_filter(x, f_of_t, q=1.2, block=256):
    """state-variable band-pass whose centre frequency follows f_of_t"""
    out = np.zeros_like(x); lo = bd = 0.0
    for i in range(0, len(x), block):
        f = 2 * np.sin(np.pi * min(f_of_t[i], SR / 6.5) / SR)
        for j in range(i, min(i + block, len(x))):
            lo += f * bd; hi_ = x[j] - lo - bd / q; bd += f * hi_; out[j] = bd
    return out
def ramp(a, b, v0, v1, shape=1.0):
    x = np.clip((t - a) / (b - a), 0, 1) ** shape
    return v0 + (v1 - v0) * x
def window(a, b, fade=0.02):
    return np.clip((t - a) / fade, 0, 1) * np.clip((b - t) / fade, 0, 1)


white = lambda: rng.standard_normal(N)

# ── crowd: many independent "voices" of band-passed noise, each breathing on its own
def crowd():
    out = np.zeros((N, 2))
    for i in range(14):
        f0 = rng.uniform(350, 2200)
        v = bp(white(), f0 * 0.75, f0 * 1.35)
        lfo = lp(white(), rng.uniform(2.5, 7), 1); lfo = 0.55 + 0.45 * lfo / (np.abs(lfo).max() + 1e-9)
        v = v * lfo / (np.abs(v).max() + 1e-9)
        p = rng.uniform(-0.9, 0.9)
        out[:, 0] += v * np.cos((p + 1) * np.pi / 4); out[:, 1] += v * np.sin((p + 1) * np.pi / 4)
    return out / 5.0
cr = crowd()
# level: a murmur in the dark, erupting when the lights strike, peak on the final hit
lvl = 0.05 + ramp(T['on'], T['hit'], 0, 0.75, 1.5) + 0.25 * env(T['hit'], 0.02, 0.5) \
    - ramp(T['slow'] - 0.25, T['slow'] + 0.15, 0, 0.42) + ramp(T['punch'], T['cut'], 0, 0.30, 2) + 0.45 * env(T['cut'], 0.02, 0.9) + ramp(T['cut'], T['cut'] + 0.05, 0, 0.12)
# bullet time: the roar sinks under a low-pass, gasps open on the beat, and comes back on the punch
muffle = np.clip(ramp(T['slow'] - 0.2, T['slow'] + 0.15, 0, 1) - 0.8 * env(T['beat'], 0.02, 0.14) - ramp(T['punch'], T['cut'] - 0.05, 0, 1, 2), 0, 1)
dull = np.stack([lp(cr[:, 0], 420, 2), lp(cr[:, 1], 420, 2)], 1) * 3.2
crowd_mix = (cr * (1 - muffle)[:, None] + dull * muffle[:, None]) * lvl[:, None]
mix += crowd_mix * 2.4

# ── camera flashes (strobes): click + bright burst + small thump + capacitor whine
for t0, pan in ((T['f1'], -0.5), (T['f2'], 0.5), (T['f3'], 0.0)):
    add(hp(white(), 2500) * env(t0, 0.001, 0.035), 0.50, pan)
    add(bp(white(), 700, 1800) * env(t0, 0.001, 0.07), 0.28, pan)
    add(np.sin(2 * np.pi * (95 * (t - t0) - 60 * np.maximum(t - t0, 0) ** 2)) * env(t0, 0.002, 0.07), 0.40, pan * 0.3)
    f = 3200 + 5200 * (1 - np.exp(-np.maximum(t - t0, 0) / 0.12))
    add(np.sin(2 * np.pi * np.cumsum(f) / SR) * env(t0 + 0.01, 0.02, 0.10), 0.035, pan)

# ── tension under the strobes: a dark drone and a noise riser into "lights on"
drone = (np.sin(2 * np.pi * 46.25 * t) + 0.5 * np.sin(2 * np.pi * 92.5 * t + 0.4) + 0.25 * np.sin(2 * np.pi * 138.7 * t)) * window(0, T['on'] + 0.05, 0.08)
add(drone * ramp(0, T['on'], 0.5, 1.0), 0.08)
rise = sweep_filter(white(), ramp(0.25, T['on'], 300, 5200, 2.2), q=2.5) * ramp(0.25, T['on'], 0, 1, 2) * window(0.25, T['on'] + 0.02, 0.012)
add(rise, 0.16, -0.2); add(np.roll(rise, 230), 0.16, 0.2)

# ── floodlights striking on: three relays + mains hum
for i in range(3):
    t0 = T['on'] + 0.045 * i
    add(bp(white(), 900, 4500) * env(t0, 0.0008, 0.018), 0.55, (-0.6, 0.0, 0.6)[i])
    add(np.sin(2 * np.pi * (140 * (t - t0) - 220 * np.maximum(t - t0, 0) ** 2)) * env(t0, 0.002, 0.09), 0.5, (-0.6, 0.0, 0.6)[i])
hum = sum(np.sin(2 * np.pi * 100 * k * t + k) / k for k in (1, 2, 3, 5, 7))
add(hum * env(T['on'] + 0.06, 0.05, 0.5), 0.05)

# ── whip-out whoosh
wh = sweep_filter(white(), 600 + 5200 * np.exp(-((t - 0.95) / 0.10) ** 2), q=1.6) * np.exp(-((t - 0.95) / 0.13) ** 2)
add(wh, 0.55, -0.35); add(np.roll(wh, 500), 0.55, 0.35)

# ── impacts: sub drop + body + crash, with confetti cannons left and right
def impact(t0, g=1.0):
    x = np.maximum(t - t0, 0)
    sub = np.sin(2 * np.pi * (38 * x + (95 - 38) * 0.11 * (1 - np.exp(-x / 0.11)))) * env(t0, 0.004, 0.30)
    body = bp(white(), 60, 240) * env(t0, 0.002, 0.16)
    crash = hp(white(), 4200) * env(t0, 0.002, 0.75) * (0.75 + 0.25 * np.sin(2 * np.pi * 9 * x))
    add(sub, 0.70 * g); add(body, 0.9 * g); add(crash, 0.12 * g, -0.4); add(hp(white(), 5200) * env(t0, 0.002, 0.6), 0.12 * g, 0.4)
    for dt, pan in ((0.0, -0.8), (0.03, 0.8)):                       # cannons
        add(bp(white(), 180, 1400) * env(t0 + dt, 0.001, 0.09), 0.5 * g, pan)
        add(hp(white(), 3000) * env(t0 + dt + 0.01, 0.01, 0.35), 0.10 * g, pan)   # paper in the air
impact(T['hit'], 0.9)
impact(T['cut'], 1.0)

# ── bullet time: time-stretch drone + the lurch on the beat
slowpad = (np.sin(2 * np.pi * 55 * t) + 0.6 * np.sin(2 * np.pi * 82.4 * t) + 0.35 * np.sin(2 * np.pi * 164.8 * t + 1.0) + 0.2 * np.sin(2 * np.pi * 220 * t))
slowpad *= window(T['slow'] - 0.15, T['punch'] + 0.25, 0.3) * (0.85 + 0.15 * np.sin(2 * np.pi * 0.9 * t))
add(slowpad, 0.045)
bw = sweep_filter(white(), 500 + 4500 * np.exp(-((t - T['beat'] - 0.02) / 0.07) ** 2), q=1.5) * np.exp(-((t - T['beat'] - 0.02) / 0.09) ** 2)
add(bw, 0.34, 0.3); add(np.roll(bw, 300), 0.34, -0.3)
xb = np.maximum(t - T['beat'], 0)
add(np.sin(2 * np.pi * (48 * xb + 50 * 0.06 * (1 - np.exp(-xb / 0.06)))) * env(T['beat'], 0.003, 0.16), 0.32)

# ── riser into the final hit: noise + rising tone + reversed crash
rz = sweep_filter(white(), ramp(T['punch'], T['cut'], 350, 7500, 2.4), q=2.8) * ramp(T['punch'], T['cut'], 0, 1, 2.2) * window(T['punch'], T['cut'] + 0.004, 0.006)
add(rz, 0.34, -0.25); add(np.roll(rz, 170), 0.34, 0.25)
f = ramp(T['punch'], T['cut'], 110, 880, 2.0)
tone = np.sin(2 * np.pi * np.cumsum(f) / SR) * ramp(T['punch'], T['cut'], 0, 1, 2.5) * window(T['punch'], T['cut'] + 0.004, 0.006)
tone *= 0.6 + 0.4 * np.sign(np.sin(2 * np.pi * np.cumsum(ramp(T['punch'], T['cut'], 6, 26, 2)) / SR))
add(lp(tone, 3000), 0.06)
rev = hp(white(), 3500) * np.exp(-np.maximum(T['cut'] - t, 0) / 0.22) * (t < T['cut'])
add(rev, 0.11)

# ── hero: an open fifth + major third rising out of the hit
chord = np.zeros(N)
for fr, g in ((73.42, 1.0), (110.0, 0.8), (146.83, 0.7), (185.0, 0.45), (220.0, 0.5), (293.66, 0.3), (369.99, 0.2)):
    for d in (-0.35, 0.35):
        chord += g * np.sin(2 * np.pi * (fr + d) * t + rng.uniform(0, 6.28)) + 0.3 * g * np.sin(2 * np.pi * 2 * (fr + d) * t)
chord = lp(chord, 1800) * env(T['cut'], 0.05, 4.0) * (t >= T['cut'])
add(chord, 0.075)

# ── master: gentle saturation, fades at both ends, headroom
mix *= 0.9
mix = np.tanh(mix * 1.15) / np.tanh(1.15)
mix *= (np.clip(t / 0.01, 0, 1) * np.clip((DUR - t) / 0.06, 0, 1))[:, None]
mix = mix / max(np.abs(mix).max(), 1e-9) * 0.89
import scipy.io.wavfile as wav
wav.write(sys.argv[1], SR, (mix * 32767).astype(np.int16))
rms = np.sqrt((mix ** 2).mean())
print('peak %.2f  rms %.3f (%.1f dBFS)' % (np.abs(mix).max(), rms, 20 * np.log10(rms)))
