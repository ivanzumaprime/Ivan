# Rebuilds the soundtrack on the new timeline: muffled intro bar, drop,
# synthesized sound design (riser, impacts, whoosh, shutter) and a reverb
# tail on the final cover.  Usage: audio.py <music.wav> <out.wav>
import sys
import numpy as np
from scipy import signal
from scipy.io import wavfile
from timeline import BEATS, HOOK, OFFSET, T, COVER_IN, DURATION, SEGMENTS

SR = 44100
rng = np.random.default_rng(7)

sr, music = wavfile.read(sys.argv[1])
assert sr == SR
music = music.astype(np.float32) / 32768.0
if music.ndim == 1:
    music = np.stack([music, music], 1)

n_out = int(round(DURATION * SR))
out = np.zeros((n_out, 2), np.float32)
s = lambda t: int(round(t * SR))


def fade(x, a, b):
    x = x.copy()
    if a: x[:a] *= np.linspace(0, 1, a)[:, None]
    if b: x[-b:] *= np.linspace(1, 0, b)[:, None]
    return x


def place(x, t, gain=1.0):
    i = s(t)
    j = min(n_out, i + len(x))
    if j > i:
        out[i:j] += gain * (x[:j - i] if x.ndim == 2 else x[:j - i, None])


def stereo(x):
    return np.stack([x, x], 1)


# Intro: one bar of music, low-passed, opening up just before the drop.
bar = music[s(BEATS[0]):s(BEATS[0]) + s(HOOK)]
lo = signal.sosfilt(signal.butter(4, 450, 'low', fs=SR, output='sos'), bar, axis=0)
mid = signal.sosfilt(signal.butter(2, 2200, 'low', fs=SR, output='sos'), bar, axis=0)
ramp = np.clip((np.arange(len(bar)) / SR - (HOOK - 0.45)) / 0.45, 0, 1)[:, None] ** 2
place(fade(lo * (1 - ramp) + mid * ramp, s(0.08), s(0.01)), 0.0, 0.75)

# Main body: the original track, cut dead on the cover beat.
src_end = COVER_IN - OFFSET
body = music[s(BEATS[0]):s(src_end)]
place(fade(body, s(0.004), s(0.008)), T(0))

# Riser into the drop: band-passed noise sweeping up.
n = s(HOOK)
noise = rng.standard_normal(n).astype(np.float32)
out_r = np.zeros(n, np.float32)
for k, f in enumerate(np.geomspace(300, 6000, 24)):
    a, b = k * n // 24, (k + 1) * n // 24
    seg = signal.sosfilt(signal.butter(2, [f * 0.8, f * 1.25], 'band', fs=SR, output='sos'),
                         noise[max(0, a - 2000):b])
    out_r[a:b] = seg[-(b - a):]
env = np.linspace(0, 1, n) ** 3
place(stereo(out_r * env * 0.35), 0.0)


def impact(dur=0.7, f0=70, f1=38, g=0.9):
    t = np.arange(s(dur)) / SR
    f = f1 + (f0 - f1) * np.exp(-t * 9)
    sub = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 5.5)
    hit = rng.standard_normal(len(t)) * np.exp(-t * 45)
    hit = signal.sosfilt(signal.butter(2, 3500, 'low', fs=SR, output='sos'), hit)
    return stereo((sub * 0.9 + hit * 0.5) * g).astype(np.float32)


def whoosh(dur=0.45):
    t = np.arange(s(dur)) / SR
    x = rng.standard_normal(len(t))
    x = signal.sosfilt(signal.butter(2, [400, 5000], 'band', fs=SR, output='sos'), x)
    env = np.sin(np.pi * (t / dur) ** 1.6) ** 2
    pan = np.linspace(-0.8, 0.8, len(t))
    return np.stack([x * env * (1 - pan) / 2, x * env * (1 + pan) / 2], 1).astype(np.float32) * 0.5


def shutter():
    def click(d):
        t = np.arange(s(d)) / SR
        c = rng.standard_normal(len(t)) * np.exp(-t * 160)
        c = signal.sosfilt(signal.butter(2, [1800, 9000], 'band', fs=SR, output='sos'), c)
        return c
    x = np.zeros(s(0.16))
    a, b = click(0.05), click(0.06)
    x[:len(a)] += a
    x[s(0.075):s(0.075) + len(b)] += b * 0.8
    return stereo(x * 0.9).astype(np.float32)


place(impact(), T(0) - 0.01)
wipe = next(g for g in SEGMENTS if g.get('wipe'))
place(whoosh(), wipe['t0'] - 0.30, 0.8)
freeze = next(g for g in SEGMENTS if g['kind'] == 'freeze')
place(shutter(), freeze['t0'] - 0.01)
place(impact(0.5, 60, 40, 0.45), freeze['t0'])

# Cover: shutter + sub hit, and the music rings out through a long reverb.
place(shutter(), COVER_IN - 0.01)
place(impact(1.2, 55, 32, 0.8), COVER_IN)
t = np.arange(s(2.2)) / SR
ir = rng.standard_normal((len(t), 2)) * np.exp(-t * 2.6)[:, None]
ir = signal.sosfilt(signal.butter(2, 3000, 'low', fs=SR, output='sos'), ir, axis=0)
last = fade(music[s(src_end - 0.35):s(src_end)], 0, s(0.01))
tail = np.stack([signal.fftconvolve(last[:, c], ir[:, c]) for c in range(2)], 1)
tail = tail / np.abs(tail).max() * 0.35
place(fade(tail[s(0.3):], 0, s(0.8)).astype(np.float32), COVER_IN)

out = fade(out, 0, s(0.4))
out /= max(1.0, np.abs(out).max() / 0.98)
wavfile.write(sys.argv[2], SR, (out * 32767).astype(np.int16))
