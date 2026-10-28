# Editorial re-edit: renders every output frame from the source frames,
# their person masks and the typography layers, and pipes them to ffmpeg.
#
# Usage: compose.py <work_dir> <fonts_dir> <out.mp4> [--stills t1,t2,...]
#   work_dir holds frames.npy (source RGB frames), masks/NNNN.png (person
#   mattes) and textmask.png (burned-in caption to remove).
import os
import sys
import subprocess
from functools import lru_cache

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

from timeline import FPS, W, H, SEGMENTS, T, COVER_IN, DURATION, CREDITS, CAPTION_FRAMES

WORK, FONTS, OUT = sys.argv[1:4]
STILLS = None
if '--stills' in sys.argv:
    STILLS = [float(x) for x in sys.argv[sys.argv.index('--stills') + 1].split(',')]

INK = (21, 20, 15)
CREAM = (241, 234, 219)
OLIVE = (84, 82, 50)
RUST = (190, 92, 48)

# Source shot boundaries (frame index of first frame of each shot).
CUTS = [0, 50, 113, 144, 177, 196, 222, 261, 290, 329]

# ---------------------------------------------------------------- source
F = np.load(os.path.join(WORK, 'frames.npy'))
FALLBACK = None


def shot_of(i):
    return max(k for k, c in enumerate(CUTS) if c <= i)


@lru_cache(maxsize=None)
def frame(i):
    f = F[i]
    if i in CAPTION_FRAMES:
        tm = cv2.imread(os.path.join(WORK, 'textmask.png'), 0)
        f = cv2.inpaint(f, tm, 9, cv2.INPAINT_TELEA)
    return f.astype(np.float32) / 255


@lru_cache(maxsize=None)
def matte(i):
    global FALLBACK
    p = os.path.join(WORK, 'masks', f'{i:04d}.png')
    if os.path.exists(p):
        m = cv2.imread(p, 0)
    else:
        if FALLBACK is None:
            FALLBACK = np.load(os.path.join(WORK, 'masks_raw.npy'), mmap_mode='r')
        m = np.array(FALLBACK[i])
    m = cv2.GaussianBlur(m.astype(np.float32) / 255, (0, 0), 1.0)
    return m


DIS = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
GX, GY = np.meshgrid(np.arange(W, dtype=np.float32), np.arange(H, dtype=np.float32))


@lru_cache(maxsize=64)
def flows(i):
    g0 = cv2.cvtColor((frame(i) * 255).astype(np.uint8), cv2.COLOR_RGB2GRAY)
    g1 = cv2.cvtColor((frame(i + 1) * 255).astype(np.uint8), cv2.COLOR_RGB2GRAY)
    return DIS.calc(g0, g1, None), DIS.calc(g1, g0, None)


def source(t, smooth):
    """RGB + matte at source time t; optical-flow interpolation for slow motion."""
    x = t * FPS
    i = int(np.floor(x))
    a = x - i
    i = min(max(i, 0), len(F) - 1)
    if not smooth or a < 0.08 or a > 0.92 or i + 1 >= len(F) or shot_of(i + 1) != shot_of(i):
        j = min(int(round(x)), len(F) - 1)
        if shot_of(j) != shot_of(i):
            j = i
        return frame(j), matte(j)
    f01, f10 = flows(i)
    def warp(img, fl, k):
        return cv2.remap(img, GX - k * fl[..., 0], GY - k * fl[..., 1], cv2.INTER_LINEAR,
                         borderMode=cv2.BORDER_REFLECT)
    rgb = (1 - a) * warp(frame(i), f01, a) + a * warp(frame(i + 1), f10, 1 - a)
    m = (1 - a) * warp(matte(i), f01, a) + a * warp(matte(i + 1), f10, 1 - a)
    return rgb, m


def zoom(img, s, cx=W / 2, cy=H / 2, dy=0.0):
    if abs(s - 1) < 1e-4 and dy == 0:
        return img
    M = np.float32([[s, 0, cx - s * cx], [0, s, cy - s * cy + dy]])
    return cv2.warpAffine(img, M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)


# ---------------------------------------------------------------- grade
def _lut():
    x = np.linspace(0, 1, 256)
    m = np.interp(x, [0, .25, .5, .75, 1], [.035, .215, .5, .785, .965])
    r = np.clip(m * 1.025 + 0.004, 0, 1)
    g = m
    b = np.clip(m * 0.965 + 0.012 * (1 - x), 0, 1)
    return np.stack([r, g, b], 1).astype(np.float32)


LUT = _lut()


def grade(rgb):
    q = np.clip(rgb * 255, 0, 255).astype(np.uint8)
    out = np.stack([LUT[q[..., c], c] for c in range(3)], -1)
    l = out @ np.float32([0.299, 0.587, 0.114])
    return np.clip(l[..., None] + (out - l[..., None]) * 1.1, 0, 1)


def luma(rgb):
    return rgb @ np.float32([0.299, 0.587, 0.114])


def bg_dim(rgb, k=0.46):
    l = luma(rgb)[..., None]
    d = (rgb * 0.25 + l * 0.75) * k
    d = d * np.float32([1.0, 0.965, 0.9]) + np.float32([0.01, 0.008, 0.0])
    return cv2.GaussianBlur(d, (0, 0), 2.2)


def bg_duo(rgb):
    l = luma(rgb)
    l = np.clip((l - 0.18) / 0.72, 0, 1)
    l = l * l * (3 - 2 * l)
    a = np.float32(INK) / 255 * 0.9 + np.float32(OLIVE) / 255 * 0.1
    b = np.float32(CREAM) / 255
    return a + (b - a) * l[..., None]


def bw(rgb):
    l = luma(rgb)
    l = np.clip((l - 0.06) / 0.88, 0, 1)
    l = l * l * (3 - 2 * l) * 0.6 + l * 0.4
    return np.repeat(l[..., None], 3, -1) * np.float32([1.0, 0.985, 0.95])


# ---------------------------------------------------------------- type
@lru_cache(maxsize=None)
def font(kind, size, wght=400, opsz=96):
    files = {'didone': 'BodoniModa[opsz,wght].ttf',
             'didone-i': 'BodoniModa-Italic[opsz,wght].ttf'}
    if kind in files:
        f = ImageFont.truetype(os.path.join(FONTS, files[kind]), size)
        f.set_variation_by_axes([wght, opsz])
        return f
    sys_fonts = {'sans': '/usr/share/fonts/opentype/inter/Inter-SemiBold.otf',
                 'sans-m': '/usr/share/fonts/opentype/inter/Inter-Medium.otf',
                 'mono': '/usr/share/fonts/truetype/jetbrains-mono/JetBrainsMono-Medium.ttf'}
    return ImageFont.truetype(sys_fonts[kind], size)


@lru_cache(maxsize=512)
def glyphs(txt, kind, size, wght, color, tracking=0.0):
    """Tight RGBA image of a text run (baseline at img height - descent)."""
    f = font(kind, size, wght)
    asc, desc = f.getmetrics()
    w = int(sum(f.getlength(c) + tracking for c in txt) - tracking + size * 0.3) + 4
    img = Image.new('RGBA', (w, asc + desc), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    x = 2.0
    for c in txt:
        d.text((x, asc), c, font=f, fill=color + (255,), anchor='ls')
        x += f.getlength(c) + tracking
    bb = img.getbbox() or (0, 0, 1, 1)
    return img.crop((bb[0], 0, bb[2], asc + desc)), asc


def text_width(txt, kind, size, wght=400, tracking=0.0):
    return glyphs(txt, kind, size, wght, (0, 0, 0), tracking)[0].width


def ease_out(p, k=4):
    p = min(max(p, 0.0), 1.0)
    return 1 - (1 - p) ** k


def put(layer, txt, kind, size, x, base, color, p=1.0, wght=400, tracking=0.0,
        alpha=1.0, slide=True, anchor='l'):
    """Draw text with its baseline at `base`; p in [0,1] drives a masked slide-up reveal."""
    if p <= 0 or alpha <= 0:
        return 0
    img, asc = glyphs(txt, kind, size, wght, color, tracking)
    if anchor == 'c':
        x -= img.width / 2
    elif anchor == 'r':
        x -= img.width
    e = ease_out(p)
    if slide:
        shifted = Image.new('RGBA', img.size, (0, 0, 0, 0))
        shifted.paste(img, (0, int(round((1 - e) * img.height * 0.9))))
        img = shifted
    if alpha * (e if not slide else 1) < 1:
        a = img.getchannel('A').point(lambda v: int(v * alpha * (e if not slide else 1)))
        img.putalpha(a)
    layer.alpha_composite(img, (int(round(x)), int(round(base - asc))))
    return img.width


def put_letters(layer, txt, kind, size, x, base, color, t, start, stagger, dur,
                wght=400, tracking=0.0):
    for k, c in enumerate(txt):
        if c != ' ':
            put(layer, c, kind, size, x, base, color, (t - start - k * stagger) / dur,
                wght=wght)
        x += font(kind, size, wght).getlength(c) + tracking
    return x


def rule(layer, x0, y, length, p, color, alpha=1.0, w=2):
    if p <= 0:
        return
    d = ImageDraw.Draw(layer)
    d.rectangle([x0, y, x0 + length * ease_out(p, 3), y + w - 1],
                fill=color + (int(255 * alpha),))


def to_np(layer):
    a = np.asarray(layer, dtype=np.float32) / 255
    return a[..., :3], a[..., 3:4]


def over(base, layer):
    rgb, a = to_np(layer)
    return base * (1 - a) + rgb * a


# ---------------------------------------------------------------- layouts
MAST = 'VESTE'
MAST_TRACK = -6
MAST_SIZE = 10
while text_width(MAST, 'didone', MAST_SIZE + 2, 900, MAST_TRACK) < W - 44:
    MAST_SIZE += 2
MAST_BASE = 318


def masthead(layer, t, color=INK, reveal=True):
    x = (W - text_width(MAST, 'didone', MAST_SIZE, 900, MAST_TRACK)) / 2
    if reveal:
        put_letters(layer, MAST, 'didone', MAST_SIZE, x, MAST_BASE, color, t, 0.12, 0.06, 0.55,
                    wght=900, tracking=MAST_TRACK)
    else:
        put(layer, MAST, 'didone', MAST_SIZE, x, MAST_BASE, color, wght=900, tracking=MAST_TRACK)
    put(layer, 'la', 'didone-i', 96, x + 6, MAST_BASE - MAST_SIZE * 0.66, RUST,
        (t - 0.5) / 0.4 if reveal else 1, wght=600)


def kicker(layer, t, color):
    put(layer, 'Nº 01', 'mono', 18, 32, 66, color, (t - 0.05) / 0.3)
    rule(layer, 104, 59, W - 104 - 220, (t - 0.1) / 0.5, color, 0.7, 1)
    put(layer, 'ÉDITION AUTOMNE', 'mono', 18, W - 32, 66, color, (t - 0.15) / 0.3, anchor='r')


def step_front(layer, seg, u):
    c = seg['chap']
    put(layer, f'Nº {c:02d}', 'mono', 19, 40, 96, CREAM, u / 0.25)
    rule(layer, 112, 89, 150, (u - 0.04) / 0.35, CREAM, 0.75, 1)
    put(layer, '05', 'mono', 19, 270, 96, CREAM, (u - 0.1) / 0.25, alpha=0.6)
    x = 36
    for k, word in enumerate(seg['title'].split(' ')):
        x += put(layer, word, 'didone-i', 86, x, 182, CREAM, (u - 0.04 - k * 0.07) / 0.4,
                 wght=500) + 20
    put(layer, seg['sub'], 'sans', 18, 41, 224, CREAM, (u - 0.16) / 0.35, tracking=2.6,
        alpha=0.92)


def step_behind(layer, seg, u):
    num = f'{seg["chap"]:02d}'
    size = 540
    f = font('didone', size, 900)
    total = sum(f.getlength(c) for c in num) - 30
    x = (W - total) / 2
    base = 880 - 24 * u
    for k, ch in enumerate(num):
        put(layer, ch, 'didone', size, x, base, CREAM, (u - k * 0.06) / 0.45, wght=900)
        x += f.getlength(ch) - 30


FOOT = 128


def footer(layer, p):
    """Cream paper band rising from the bottom edge; returns its eased progress."""
    e = ease_out(p, 4)
    if e <= 0:
        return 0.0
    d = ImageDraw.Draw(layer)
    top = H - FOOT * e
    d.rectangle([0, top, W, H], fill=CREAM + (255,))
    d.rectangle([36, top + 18, W - 36, top + 18], fill=INK + (int(160 * e),))
    return e


def top_shade(img, strength=0.5, height=380):
    y = np.linspace(1, 0, height, dtype=np.float32) ** 1.6
    img[:height] *= (1 - strength * y)[:, None, None]
    return img


VIG = None


def finish(img, t):
    global VIG
    if VIG is None:
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        r = np.sqrt(((xx - W / 2) / (W * 0.62)) ** 2 + ((yy - H / 2) / (H * 0.62)) ** 2)
        VIG = (1 - 0.22 * np.clip(r - 0.45, 0, 1) ** 1.5)[..., None]
    img = img * VIG
    rng = np.random.default_rng(int(t * FPS))
    g = rng.standard_normal((H // 2, W // 2)).astype(np.float32)
    g = cv2.resize(g, (W, H), interpolation=cv2.INTER_LINEAR)
    img = img + g[..., None] * 0.022 * (0.5 + 0.5 * (1 - luma(np.clip(img, 0, 1))[..., None]))
    return np.clip(img, 0, 1)


def flash(img, t, at, decay=0.09, pre=0.035, color=(1, 1, 1), peak=0.95):
    if at - pre <= t < at:
        a = peak * (t - at + pre) / pre
    elif t >= at:
        a = peak * np.exp(-(t - at) / decay)
    else:
        return img
    return img * (1 - a) + np.float32(color) * a


# ---------------------------------------------------------------- render
CHAP_START = {}
for g in SEGMENTS:
    if 'chap' in g and g['kind'] == 'step' and not g.get('cont'):
        CHAP_START[g['chap']] = g['t0']


def render(t):
    seg = next(g for g in SEGMENTS if g['t0'] <= t < g['t1']) if t < DURATION else SEGMENTS[-1]
    u = t - seg['t0']
    kind = seg['kind']
    src_t = seg['src0'] + u * seg['speed']
    rgb, m = source(src_t, smooth=seg['speed'] < 0.9 and seg['speed'] > 0)

    # camera moves
    if kind == 'hook':
        s, dy = 1.0 + 0.05 * u / (seg['t1'] - seg['t0']), 0
    elif kind == 'cover':
        s, dy = 1.0 + 0.035 * ease_out(u / 2.0, 2), 0
    elif kind == 'step':
        s = 1.0 + (0.07 * (1 - ease_out(u / 0.32, 3)) if not seg.get('cont') else 0)
        if seg.get('wipe'):
            s += 0.05 * u / (seg['t1'] - seg['t0'])
        dy = 0
    else:
        s, dy = 1.0, 0
    rgb, m = zoom(rgb, s, dy=dy), zoom(m, s, dy=dy)[..., None]

    subj = grade(rgb)
    behind = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    front = Image.new('RGBA', (W, H), (0, 0, 0, 0))

    if kind in ('hook', 'cover'):
        bg = bg_duo(rgb)
        masthead(behind, u, reveal=(kind == 'hook'))
        kicker(front, u if kind == 'hook' else 9, INK)
        if kind == 'hook':
            p = footer(front, (u - 0.45) / 0.35)
            put(front, 'Comment la porter,', 'didone-i', 46, 36, H - 70, INK, (u - 0.6) / 0.4,
                wght=500, alpha=p)
            put(front, 'EN CINQ ÉTAPES', 'sans', 17, W - 36, H - 78, INK, (u - 0.72) / 0.35,
                tracking=3.2, anchor='r', alpha=p)
        else:
            p = footer(front, (u - 0.2) / 0.35)
            put(front, 'Le cuir olive,', 'didone-i', 46, 36, H - 70, INK, (u - 0.3) / 0.4,
                wght=500, alpha=p)
            put(front, 'SUPERPOSÉ', 'sans', 17, W - 36, H - 92, INK, (u - 0.42) / 0.35,
                tracking=3.2, anchor='r', alpha=p)
            put(front, 'EN 5 ÉTAPES', 'sans', 17, W - 36, H - 64, INK, (u - 0.5) / 0.35,
                tracking=3.2, anchor='r', alpha=p)
        out = over(bg, behind)
        out = out * (1 - m) + subj * m
        out = over(out, front)
    elif kind == 'freeze':
        # contact print: the frame becomes a photo on paper
        p = ease_out(u / 0.22, 3)
        sc = 1 - 0.14 * p
        ang = -2.2 * p
        photo = bw(subj * m + bg_dim(rgb, 0.85) * (1 - m))
        M = cv2.getRotationMatrix2D((W / 2, H / 2 - 30 * p), ang, sc)
        paper = np.ones((H, W, 3), np.float32) * np.float32(CREAM) / 255
        border = 14 * p
        card = np.ones((H, W, 3), np.float32)
        shadow = cv2.GaussianBlur(cv2.warpAffine(np.ones((H, W), np.float32), M, (W, H)),
                                  (0, 0), 14)[..., None]
        out = paper * (1 - 0.35 * shadow * p)
        cm = cv2.warpAffine(np.pad(np.ones((H - 2 * int(border), W - 2 * int(border)), np.float32),
                                   int(border), constant_values=1), M, (W, H))[..., None]
        out = out * (1 - cm) + card * cm
        inner = np.zeros((H, W), np.float32)
        b = int(border)
        inner[b:H - b, b:W - b] = 1
        im = cv2.warpAffine(inner, M, (W, H))[..., None]
        ph = cv2.warpAffine(photo, M, (W, H))
        out = out * (1 - im) + ph * im
        put(front, 'Nº 05 — LE LOOK', 'mono', 18, 40, 1238, INK, (u - 0.1) / 0.2)
        put(front, 'PRISE 01', 'mono', 18, W - 40, 1238, INK, (u - 0.14) / 0.2, anchor='r')
        out = over(out, front)
    else:
        bg = bg_dim(rgb, 0.5 if kind == 'step' else 0.56)
        if kind == 'step':
            cu = t - CHAP_START[seg['chap']]
            step_behind(behind, seg, cu)
            step_front(front, seg, cu)
        else:  # walk: credits sit behind the subject
            put(behind, 'LE LOOK COMPLET', 'mono', 18, 40, 100, CREAM, u / 0.25)
            rule(behind, 40, 116, 230, (u - 0.05) / 0.4, CREAM, 0.7, 1)
            for k, c in enumerate(CREDITS):
                put(behind, f'{k + 1:02d}', 'mono', 16, 40, 156 + k * 36, RUST, (u - 0.15 - k * 0.2) / 0.3)
                put(behind, c, 'sans-m', 23, 80, 157 + k * 36, CREAM, (u - 0.17 - k * 0.2) / 0.3)
        bg = top_shade(bg, 0.45)
        out = over(bg, behind)
        out = out * (1 - m) + subj * m
        out = top_shade(out, 0.28, 300) if kind == 'step' else out
        out = over(out, front)

    # transitions
    wipe = next(g for g in SEGMENTS if g.get('wipe'))
    w0 = wipe['t0']
    if w0 - 0.2 <= t < w0 + 0.26:
        if t < w0:
            top = H * (1 - ease_out((t - (w0 - 0.2)) / 0.2, 3))
            y0, y1 = int(top), H
        else:
            y0, y1 = 0, int(H * (1 - ease_out((t - w0) / 0.26, 3)))
        out[y0:y1] = np.float32(OLIVE) / 255
        if y1 - y0 > 6:
            edge = y0 if t < w0 else y1 - 3
            out[max(edge, 0):max(edge, 0) + 3] = np.float32(CREAM) / 255
    out = flash(out, t, T(0))
    freeze = next(g for g in SEGMENTS if g['kind'] == 'freeze')
    out = flash(out, t, freeze['t0'], decay=0.07)
    out = flash(out, t, COVER_IN, decay=0.1)
    out = finish(out, t)
    if t > DURATION - 0.35:
        out *= max(0.0, (DURATION - t) / 0.35)
    return out


def main():
    if STILLS:
        for t in STILLS:
            img = (render(t) * 255).astype(np.uint8)
            cv2.imwrite(f'{OUT}_{t:05.2f}.png', cv2.cvtColor(img, cv2.COLOR_RGB2BGR))
        return
    n = int(round(DURATION * FPS))
    ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24',
                           '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-c:v', 'libx264',
                           '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p', OUT],
                          stdin=subprocess.PIPE)
    for k in range(n):
        ff.stdin.write((render(k / FPS) * 255 + 0.5).astype(np.uint8).tobytes())
        if k % 60 == 0:
            print(f'{k}/{n}', flush=True)
    ff.stdin.close()
    ff.wait()


if __name__ == '__main__':
    main()
