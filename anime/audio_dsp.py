"""Audio DSP toolbox for THE HUNTER AND THE HERO (48 kHz, float32/64 numpy, no samples, no TTS)."""
import zlib
import numpy as np
from scipy import signal
from numba import njit

SR = 48000
DUR = 60.0
N = int(round(DUR * SR))          # 2,880,000


def ns(t):
    return int(round(float(t) * SR))


def mtof(m):
    return 440.0 * 2.0 ** ((np.asarray(m, dtype=np.float64) - 69.0) / 12.0)


def sub_rng(seed, name, idx=0):
    """Deterministic child RNG per (seed, name, idx)."""
    return np.random.default_rng([int(seed), zlib.crc32(name.encode()) & 0x7FFFFFFF, int(idx)])


def db(x):
    return 10.0 ** (np.asarray(x, dtype=np.float64) / 20.0)


# ---------------------------------------------------------------- filters
_sos_cache = {}


def _sos(kind, f, order):
    key = (kind, tuple(np.atleast_1d(f).tolist()), order)
    s = _sos_cache.get(key)
    if s is None:
        ff = np.clip(np.atleast_1d(f).astype(float), 8.0, SR * 0.495)
        s = signal.butter(order, ff if len(ff) > 1 else ff[0], btype=kind, fs=SR, output="sos")
        _sos_cache[key] = s
    return s


def lp(x, f, order=4):
    return signal.sosfilt(_sos("lowpass", f, order), x, axis=-1).astype(np.float32)


def hp(x, f, order=4):
    return signal.sosfilt(_sos("highpass", f, order), x, axis=-1).astype(np.float32)


def bp(x, lo, hi, order=2):
    return signal.sosfilt(_sos("bandpass", (lo, hi), order), x, axis=-1).astype(np.float32)


def resonator(x, f, bw):
    """Static 2-pole resonator (peak gain ~1)."""
    r = np.exp(-np.pi * bw / SR)
    th = 2 * np.pi * f / SR
    b0 = (1 - r * r) * np.sin(th)
    return signal.lfilter([b0], [1.0, -2 * r * np.cos(th), r * r], x).astype(np.float32)


def onepole_lp(x, tau_s):
    a = np.exp(-1.0 / (max(tau_s, 1e-6) * SR))
    return signal.lfilter([1 - a], [1, -a], x)


def smooth(x, ms):
    """Zero-phase smoothing (moving average) for control curves."""
    n = max(1, int(ms * 1e-3 * SR))
    from scipy.ndimage import uniform_filter1d
    return uniform_filter1d(x, n, mode="nearest")


# ---------------------------------------------------------------- numba kernels
@njit(cache=True)
def _tv_res(x, f, bw, sr):
    n = len(x)
    y = np.zeros(n)
    y1 = 0.0
    y2 = 0.0
    for i in range(n):
        r = np.exp(-np.pi * bw[i] / sr)
        th = 2.0 * np.pi * f[i] / sr
        b0 = (1.0 - r * r) * np.sin(th)
        y0 = b0 * x[i] + 2.0 * r * np.cos(th) * y1 - r * r * y2
        y2 = y1
        y1 = y0
        y[i] = y0
    return y


@njit(cache=True)
def _tv_svf(x, fc, q, mode, sr):
    n = len(x)
    y = np.zeros(n)
    ic1 = 0.0
    ic2 = 0.0
    for i in range(n):
        g = np.tan(np.pi * min(fc[i], 0.49 * sr) / sr)
        k = 1.0 / q[i]
        a1 = 1.0 / (1.0 + g * (g + k))
        a2 = g * a1
        a3 = g * a2
        v3 = x[i] - ic2
        v1 = a1 * ic1 + a2 * v3
        v2 = ic2 + a2 * ic1 + a3 * v3
        ic1 = 2.0 * v1 - ic1
        ic2 = 2.0 * v2 - ic2
        if mode == 0:
            y[i] = v2
        elif mode == 1:
            y[i] = v1
        else:
            y[i] = x[i] - k * v1 - v2
    return y


@njit(cache=True)
def _saw_blep(freq, phase0, sr):
    n = len(freq)
    y = np.empty(n)
    ph = phase0
    for i in range(n):
        dt = freq[i] / sr
        v = 2.0 * ph - 1.0
        if ph < dt:
            t = ph / dt
            v -= (t + t - t * t - 1.0)
        elif ph > 1.0 - dt:
            t = (ph - 1.0) / dt
            v -= (t * t + t + t + 1.0)
        y[i] = v
        ph += dt
        if ph >= 1.0:
            ph -= 1.0
    return y


@njit(cache=True)
def _gain_smooth(g, att, rel):
    n = len(g)
    out = np.empty(n)
    cur = 1.0
    for i in range(n):
        if g[i] < cur:
            cur = g[i] + (cur - g[i]) * att
        else:
            cur = g[i] + (cur - g[i]) * rel
        out[i] = cur
    return out


def tv_res(x, f, bw):
    n = len(x)
    f = np.broadcast_to(np.asarray(f, dtype=np.float64), (n,)).copy()
    bw = np.broadcast_to(np.asarray(bw, dtype=np.float64), (n,)).copy()
    return _tv_res(np.asarray(x, dtype=np.float64), f, bw, float(SR)).astype(np.float32)


def tv_svf(x, fc, q=0.7, mode="lp"):
    n = len(x)
    fc = np.broadcast_to(np.asarray(fc, dtype=np.float64), (n,)).copy()
    q = np.broadcast_to(np.asarray(q, dtype=np.float64), (n,)).copy()
    m = {"lp": 0, "bp": 1, "hp": 2}[mode]
    return _tv_svf(np.asarray(x, dtype=np.float64), fc, q, m, float(SR)).astype(np.float32)


def saw(freq, phase0=0.0):
    """Band-limited (polyBLEP) saw. freq: Hz array per sample."""
    return _saw_blep(np.asarray(freq, dtype=np.float64), float(phase0), float(SR)).astype(np.float32)


def phase_of(freq):
    return 2 * np.pi * np.cumsum(np.asarray(freq, dtype=np.float64)) / SR


# ---------------------------------------------------------------- envelopes / utils
def tvec(n):
    return np.arange(n, dtype=np.float64) / SR


def expenv(n, tau, attack=0.001):
    t = tvec(n)
    e = np.exp(-t / tau)
    if attack > 0:
        e *= np.minimum(1.0, t / attack)
    return e.astype(np.float32)


def fade(x, n_in=0, n_out=0):
    x = np.array(x, dtype=np.float32, copy=True)
    n = x.shape[-1]
    if n_in > 0:
        n_in = min(n_in, n)
        x[..., :n_in] *= (0.5 - 0.5 * np.cos(np.pi * np.arange(n_in) / n_in)).astype(np.float32)
    if n_out > 0:
        n_out = min(n_out, n)
        x[..., n - n_out:] *= (0.5 + 0.5 * np.cos(np.pi * np.arange(n_out) / n_out)).astype(np.float32)
    return x


def interp_curve(points, n, t0=0.0):
    """Piecewise-linear control curve from [(t_s, value), ...] sampled at SR for n samples starting at t0."""
    pts = np.array(points, dtype=np.float64)
    t = t0 + np.arange(n) / SR
    return np.interp(t, pts[:, 0], pts[:, 1])


def pan_gains(p):
    th = (np.clip(p, -1, 1) + 1.0) * np.pi / 4.0
    return np.cos(th), np.sin(th)


def to_stereo(x, p=0.0):
    x = np.asarray(x, dtype=np.float32)
    if x.ndim == 2:
        return x
    gl, gr = pan_gains(p)
    return np.stack([x * np.float32(gl), x * np.float32(gr)])


def pan_sweep(x, p0, p1, curve=None):
    n = len(x)
    p = np.linspace(p0, p1, n) if curve is None else curve
    gl, gr = pan_gains(p)
    return np.stack([x * gl.astype(np.float32), x * gr.astype(np.float32)])


def place(bus, clip, t=None, start=None, gain=1.0, pan=None):
    """Add clip (mono or stereo) into bus (2,N) at time t (s) / sample start. Truncates to bounds."""
    if start is None:
        start = ns(t)
    clip = np.asarray(clip, dtype=np.float32)
    if clip.ndim == 1:
        clip = to_stereo(clip, 0.0 if pan is None else pan)
    elif pan is not None:
        # re-balance stereo clip
        gl, gr = pan_gains(pan)
        clip = clip * np.array([[gl * 1.4142], [gr * 1.4142]], dtype=np.float32)
    n = bus.shape[1]
    a = max(0, -start)
    b = min(clip.shape[1], n - start)
    if b <= a:
        return
    bus[:, start + a:start + b] += clip[:, a:b] * np.float32(gain)


def peak_norm(x, peak=1.0):
    m = float(np.max(np.abs(x))) + 1e-12
    return x * np.float32(peak / m)


def rms(x):
    return float(np.sqrt(np.mean(np.square(x, dtype=np.float64)) + 1e-30))


def soft_sat(x, drive=1.0):
    return (np.tanh(x * drive) / np.tanh(drive)).astype(np.float32)


# ---------------------------------------------------------------- reverb
def make_ir(rng, rt60=2.0, predelay=0.0, early=(), hi_mult=0.45, lo_mult=1.25, length=None,
            gloom=1.0, stereo=True):
    """Synthetic impulse response: 3-band decaying noise (freq-dependent RT) + discrete early reflections.
    early: iterable of (delay_s, gain, pan) discrete slap reflections. Energy-normalised (sum ir^2 = 1)."""
    L = int((length or rt60 * 1.25 + predelay + 0.2) * SR)
    t = np.arange(L) / SR
    nch = 2 if stereo else 1
    ir = np.zeros((nch, L), dtype=np.float64)
    for c in range(nch):
        w = rng.standard_normal(L)
        low = signal.sosfilt(_sos("lowpass", 500.0, 2), w)
        high = signal.sosfilt(_sos("highpass", 3500.0, 2), w)
        mid = w - low - high
        if gloom != 1.0:
            high = high * gloom
        k = 6.9078
        env = lambda rt: np.exp(-k * np.maximum(t - predelay, 0) / rt)
        y = low * env(rt60 * lo_mult) + mid * env(rt60) * 0.9 + high * env(rt60 * hi_mult) * 0.7
        y *= np.minimum(1.0, np.maximum(t - predelay, 0) / 0.004 + 0.0)
        y[t < predelay] = 0
        # density build-up: sparse at the start
        y *= 1.0 - 0.85 * np.exp(-np.maximum(t - predelay, 0) / 0.03)
        ir[c] = y
    for (d, g, p) in early:
        i = int((predelay + d) * SR)
        gl, gr = pan_gains(p)
        if i < L - 64:
            burst = rng.standard_normal(48) * np.hanning(48)
            burst = signal.sosfilt(_sos("lowpass", 5000.0, 2), burst)
            ir[0, i:i + 48] += g * gl * 1.41 * burst
            if nch > 1:
                ir[1, i:i + 48] += g * gr * 1.41 * burst
    e = np.sqrt(np.sum(ir ** 2) / nch)
    ir = ir / (e + 1e-12)
    return ir.astype(np.float32)


def convolve_stereo(x, ir, wet=1.0):
    """x: (2,n) float32; ir: (2,L). returns wet signal (2,n) (truncated to n)."""
    n = x.shape[1]
    out = np.zeros((2, n), dtype=np.float32)
    for c in range(2):
        out[c] = signal.oaconvolve(x[c].astype(np.float32), ir[c if ir.shape[0] > 1 else 0], mode="full")[:n] * np.float32(wet)
    return out


def reverb_tail_clip(clip, ir, extra_s=None):
    """Reverb for a short stereo/mono clip, returns longer stereo clip (dry not included)."""
    if clip.ndim == 1:
        clip = np.stack([clip, clip])
    L = clip.shape[1] + ir.shape[1] - 1
    out = np.zeros((2, L), dtype=np.float32)
    for c in range(2):
        out[c] = signal.oaconvolve(clip[c], ir[c if ir.shape[0] > 1 else 0], mode="full")
    return out


# ---------------------------------------------------------------- loudness (BS.1770-style K weighting, 48 kHz)
_K_SHELF = (np.array([1.53512485958697, -2.69169618940638, 1.19839281085285]),
            np.array([1.0, -1.69065929318241, 0.73248077421585]))
_K_HP = (np.array([1.0, -2.0, 1.0]), np.array([1.0, -1.99004745483398, 0.99007225036621]))


def kweight(x):
    y = signal.lfilter(*_K_SHELF, x, axis=-1)
    return signal.lfilter(*_K_HP, y, axis=-1)


def lufs_ms(kw):
    """Mean-square sum over channels -> LUFS (kw: K-weighted (2,n) )."""
    ms = np.sum(np.mean(np.square(kw, dtype=np.float64), axis=-1))
    return -0.691 + 10.0 * np.log10(ms + 1e-14)


def lufs_range(x, t0, t1, kw=None):
    """Ungated loudness of x between t0,t1 (s). Pass precomputed K-weighted signal kw for speed."""
    if kw is None:
        kw = kweight(x)
    return lufs_ms(kw[:, ns(t0):ns(t1)])


def lufs_integrated(x, kw=None):
    if kw is None:
        kw = kweight(x)
    blk = int(0.4 * SR)
    hop = int(0.1 * SR)
    n = kw.shape[1]
    idx = np.arange(0, n - blk + 1, hop)
    cs = np.cumsum(np.concatenate([np.zeros((2, 1)), np.square(kw, dtype=np.float64)], axis=1), axis=1)
    ms = (cs[:, idx + blk] - cs[:, idx]).sum(axis=0) / blk
    l = -0.691 + 10 * np.log10(ms + 1e-14)
    g1 = l > -70
    if not g1.any():
        return -70.0
    rel = -0.691 + 10 * np.log10(np.mean(ms[g1])) - 10
    g2 = g1 & (l > rel)
    if not g2.any():
        return -70.0
    return -0.691 + 10 * np.log10(np.mean(ms[g2]) + 1e-14)
