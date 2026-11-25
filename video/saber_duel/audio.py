"""Synthesizes the duel soundtrack from audio.json (events + per-frame blade speeds).
Usage: python3 audio.py audio.json out.wav"""
import json, sys
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
import wave

SR = 48000
DUR = 15.0
N = int(SR * DUR)
rng = np.random.default_rng(7)
data = json.load(open(sys.argv[1]))
t = np.arange(N) / SR


def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
def bp(x, a, b, o=2): return sosfilt(butter(o, [a, b], 'band', fs=SR, output='sos'), x)


def place(buf, sig, at, gain=1.0, pan=0.0):
    i = int(at * SR)
    if i >= N: return
    sig = sig[: N - max(i, 0)]
    if i < 0: sig = sig[-i:]; i = 0
    l = np.cos((pan + 1) * np.pi / 4); r = np.sin((pan + 1) * np.pi / 4)
    buf[0, i:i + len(sig)] += sig * gain * l * 1.414
    buf[1, i:i + len(sig)] += sig * gain * r * 1.414


def env(n, a, d):
    e = np.exp(-np.arange(n) / SR / d)
    na = max(1, int(a * SR)); e[:na] *= np.linspace(0, 1, na)
    return e


def noise(sec): return rng.standard_normal(int(sec * SR))


sfx = np.zeros((2, N)); mus = np.zeros((2, N))

# ---------------------------------------------------------------- saber hums
fr = data['frames']
ft = np.array([f['t'] for f in fr])
for who, pan, base in [('J', -0.35, 92.0), ('S', 0.35, 78.0)]:
    v = np.array([f[who]['v'] for f in fr]); lit = np.array([f[who]['lit'] for f in fr])
    v = np.convolve(v, np.ones(4) / 4, mode='same')
    vs = np.interp(t, ft, v); ls = np.interp(t, ft, lit)
    sw = np.clip(vs / 2500, 0, 1.4)
    f0 = base * (1 + 0.35 * sw)
    ph = 2 * np.pi * np.cumsum(f0) / SR
    hum = (np.sin(ph) + 0.6 * np.sin(2 * ph + 0.3) + 0.35 * np.sign(np.sin(ph * 1.003)) * 0.5
           + 0.25 * np.sin(3.01 * ph))
    hum *= 1 + 0.15 * np.sin(2 * np.pi * 7 * t)
    swoosh = bp(noise(DUR)[:N], 300, 2500) * sw ** 1.5 * 0.9
    sig = lp(hum, 900) * 0.16 * (0.6 + 0.8 * sw) + swoosh * 0.25
    sig *= ls
    place(sfx, sig, 0, 1.0, pan)

# ---------------------------------------------------------------- one-shots
def clash(k):
    n = int(0.9 * SR)
    crack = hp(noise(0.9), 1500) * env(n, 0.001, 0.07)
    sizzle = bp(noise(0.9), 2500, 9000) * env(n, 0.002, 0.25) * (0.5 + 0.5 * (rng.random(n) > 0.6))
    tt = np.arange(n) / SR
    zap = np.sin(2 * np.pi * (900 * tt + 0 * tt)) * np.sign(np.sin(2 * np.pi * 61 * tt)) * env(n, 0.001, 0.05)
    thump = np.sin(2 * np.pi * (120 * tt - 60 * tt * tt * 10)) * env(n, 0.002, 0.12)
    return (crack * 0.6 + sizzle * 0.35 + zap * 0.25 + thump * 0.8 * k) * (0.6 + 0.4 * k)


def boom(sec=2.0, f0=55):
    n = int(sec * SR); tt = np.arange(n) / SR
    s = np.sin(2 * np.pi * (f0 * tt + 60 * (1 - np.exp(-tt * 18)) / 18 * 3)) * env(n, 0.003, 0.45)
    rumble = lp(noise(sec), 180) * env(n, 0.01, 0.6) * 2.5
    debris = bp(noise(sec), 800, 5000) * env(n, 0.005, 0.18) * 0.4
    return s + rumble + debris


def whoosh(sec=0.5, up=True):
    n = int(sec * SR); x = noise(sec)
    e = np.sin(np.pi * np.linspace(0, 1, n)) ** 2
    return bp(x, 250, 3000) * e


def ignite():
    n = int(0.8 * SR); tt = np.arange(n) / SR
    snap = hp(noise(0.8), 2000) * env(n, 0.001, 0.03)
    f = 60 + 900 * np.exp(-tt * 25)
    sw = np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.002, 0.35)
    hiss = bp(noise(0.8), 1500, 7000) * env(n, 0.005, 0.2)
    return snap * 0.7 + lp(sw, 2500) * 0.5 + hiss * 0.35


def extinguish():
    n = int(0.7 * SR); tt = np.arange(n) / SR
    f = 400 * np.exp(-tt * 5) + 40
    s = np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)) * env(n, 0.005, 0.25)
    return lp(s, 1500) * 0.35 + bp(noise(0.7), 1000, 5000) * env(n, 0.01, 0.15) * 0.3


def kick_hit():
    n = int(0.5 * SR); tt = np.arange(n) / SR
    return np.sin(2 * np.pi * (90 * tt - 40 * tt * tt)) * env(n, 0.001, 0.1) + lp(noise(0.5), 1200) * env(n, 0.001, 0.05) * 0.8


def push_fx():
    n = int(1.0 * SR); tt = np.arange(n) / SR
    wob = np.sin(2 * np.pi * (40 + 30 * np.exp(-tt * 4)) * tt) * env(n, 0.01, 0.5)
    rush = lp(noise(1.0), 900) * env(n, 0.005, 0.35) * 2
    return wob * 0.9 + rush * 0.6


def slowmo_drop():
    n = int(1.2 * SR); tt = np.arange(n) / SR
    f = 300 * np.exp(-tt * 3) + 35
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.01, 0.6)
    return s * 0.5 + lp(noise(1.2), 400) * env(n, 0.01, 0.5) * 0.6


for e in data['events']:
    ty, at, k = e['type'], e['t'], e['k'] or 1.0
    if ty == 'clash': place(sfx, clash(k), at, 0.9, (rng.random() - .5) * 0.4)
    elif ty == 'slam': place(sfx, boom(2.2, 45), at, 0.9); place(sfx, clash(1.6), at, 0.8)
    elif ty == 'cut':
        place(sfx, boom(3.0, 38), at, 1.0); place(sfx, clash(2.0), at, 0.9)
        place(sfx, whoosh(0.7), at - 0.45, 0.8)
    elif ty == 'kick': place(sfx, kick_hit(), at, 0.9)
    elif ty == 'push': place(sfx, push_fx(), at - 0.05, 1.0); place(sfx, whoosh(0.6), at - 0.1, 0.5)
    elif ty == 'throw': place(sfx, whoosh(0.8), at, 0.6)
    elif ty == 'whoosh': place(sfx, whoosh(0.4), at - 0.15, 0.6)
    elif ty == 'ignite': place(sfx, ignite(), at, 0.9, -0.4 if e['who'] == 'J' else 0.4)
    elif ty == 'off': place(sfx, extinguish(), at - 0.1, 0.8, -0.4 if e['who'] == 'J' else 0.4)
for a, b, v in data['slow']:
    place(sfx, slowmo_drop(), a - 0.05, 0.7)

# ---------------------------------------------------------------- music bed (D minor, 150 bpm)
bpm = 150; beat = 60 / bpm
cut_t = next(e['t'] for e in data['events'] if e['type'] == 'cut')
first = next(e['t'] for e in data['events'] if e['type'] == 'clash')


def taiko(g=1.0):
    n = int(0.7 * SR); tt = np.arange(n) / SR
    body = np.sin(2 * np.pi * (70 * tt + 30 * (1 - np.exp(-tt * 30)) / 30)) * env(n, 0.002, 0.18)
    skin = bp(noise(0.7), 200, 1500) * env(n, 0.001, 0.04)
    return (body + skin * 0.5) * g


def hat():
    n = int(0.08 * SR); return hp(noise(0.08), 7000) * env(n, 0.0005, 0.015)


def braam(f=73.42, sec=2.5):
    n = int(sec * SR); tt = np.arange(n) / SR; s = np.zeros(n)
    for m, det in [(1, 0), (1, 0.4), (1.5, 0.2), (2, -0.3), (2.4, 0.1)]:
        s += ((2 * ((f * m + det) * tt % 1) - 1))
    cutoff_env = 200 + 1800 * np.exp(-tt * 2.5)
    out = np.zeros(n); blk = 2400
    for i in range(0, n, blk):
        out[i:i + blk] = lp(s[i:i + blk], float(cutoff_env[i]))
    return out * env(n, 0.03, 1.2) * 0.12


# drone from first clash
dr = np.zeros(N)
for f, a in [(36.71, 1), (73.42, 0.5), (110.0, 0.2)]:
    dr += a * np.sin(2 * np.pi * f * t + np.sin(2 * np.pi * 0.2 * t))
drone_env = np.clip((t - 0.2) / 1.5, 0, 1) * (1 - 0.6 * ((t > cut_t) & (t < cut_t + 1.4)))
place(mus, lp(dr, 200) * drone_env * 0.18, 0)

# drum pattern: sparse intro build, full groove during fight, drop-out at cut
pat = [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0]
step = beat / 4
i = 0; tt0 = first
while True:
    at = tt0 + i * step
    if at > cut_t - 0.6: break
    if pat[i % 16]: place(mus, taiko(1.0 if i % 16 == 0 else 0.7), at, 0.55, 0)
    if i % 2 == 1: place(mus, hat(), at, 0.12, 0.3 if i % 4 == 1 else -0.3)
    i += 1
# intro build: accelerating hits into first clash
for j, at in enumerate(np.linspace(0.9, first - 0.05, 7) ** 1):
    place(mus, taiko(0.5 + j * 0.08), at, 0.5)
# riser into final charge
rn = int(1.6 * SR)
rs = bp(noise(1.6), 500, 6000) * np.linspace(0, 1, rn) ** 2
place(mus, rs, cut_t - 1.6, 0.35)
# braams
place(mus, braam(), first, 1.0)
place(mus, braam(73.42 / 2 * 1.0, 3.5), cut_t, 1.2)
place(mus, braam(87.31, 2.0), next(e['t'] for e in data['events'] if e['type'] == 'slam'), 0.8)
# end chord swell (D major-ish resolve → light wins)
end_t = 13.6
n = int((DUR - end_t) * SR); tt = np.arange(n) / SR
pad = sum(np.sin(2 * np.pi * f * tt) for f in [146.83, 185.0, 220.0, 293.66]) / 4
pad *= np.clip(tt / 0.4, 0, 1) * np.clip((DUR - end_t - tt) / 0.5, 0, 1)
place(mus, pad * 0.25, end_t)
place(mus, taiko(1.2), end_t, 0.6)

# ---------------------------------------------------------------- reverb + mix
ir_n = int(1.6 * SR)
ir = rng.standard_normal(ir_n) * np.exp(-np.arange(ir_n) / SR / 0.45)
ir = lp(ir, 5000); ir /= np.abs(ir).sum() ** 0.5 * 12
mix = sfx + mus * 0.9
wet = np.stack([fftconvolve(mix[c], ir)[:N] for c in range(2)])
out = mix + wet * 0.35
# glue: soft clip + normalize
out = np.tanh(out * 1.2)
out /= np.abs(out).max() / 0.92
fade = int(0.3 * SR); out[:, -fade:] *= np.linspace(1, 0, fade)
pcm = (out.T * 32767).astype(np.int16)
with wave.open(sys.argv[2], 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print('ok', out.shape)
