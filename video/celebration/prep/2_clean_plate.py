# Step 2: clean background plate (LaMa inpainting), coarse -> square crops -> edge ring refinement.
import sys, time
import numpy as np, cv2, onnxruntime as ort
from scipy import ndimage as ndi

S, SRC = sys.argv[1], sys.argv[2]
M, W = S + '/models/', S + '/work/'
img = cv2.cvtColor(cv2.imread(SRC), cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
H, Wd = img.shape[:2]
matte = np.load(W + 'matte.npy')

so = ort.SessionOptions(); so.intra_op_num_threads = 2
lama = ort.InferenceSession(M + 'lama.onnx', so, providers=['CPUExecutionProvider'])
print([(i.name, i.shape) for i in lama.get_inputs()], [(o.name, o.shape) for o in lama.get_outputs()])


def inpaint512(im, mk):
    """im HxWx3 float 0..1 (512x512), mk HxW 0/1"""
    x = im.transpose(2, 0, 1)[None].astype(np.float32)
    m = (mk > 0.5).astype(np.float32)[None, None]
    y = lama.run(None, {'image': x, 'mask': m})[0][0].transpose(1, 2, 0)
    if y.max() > 2: y = y / 255.0
    return y.clip(0, 1)


def inpaint_region(im, mk, x0, y0, w, h):
    crop = im[y0:y0 + h, x0:x0 + w]
    cm = mk[y0:y0 + h, x0:x0 + w]
    a = cv2.resize(crop, (512, 512), interpolation=cv2.INTER_AREA)
    b = cv2.resize(cm.astype(np.float32), (512, 512), interpolation=cv2.INTER_LINEAR)
    b = (b > 0.01).astype(np.float32)
    r = inpaint512(a, b)
    interp = cv2.INTER_CUBIC if w > 512 else cv2.INTER_AREA
    return cv2.resize(r, (w, h), interpolation=interp)


k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (31, 31))
hole = cv2.dilate((matte > 0.03).astype(np.uint8), k).astype(bool)
print('hole frac', hole.mean())

# 1) coarse global pass
t = time.time()
coarse = inpaint_region(img, hole, 0, 0, Wd, H)
plate = np.where(hole[..., None], coarse, img)
print('coarse', time.time() - t)

# 2) square crops down the frame, blended with a vertical feather
acc = np.zeros_like(img); wacc = np.zeros((H, Wd, 1), np.float32)
ys = np.linspace(0, H - Wd, 4).round().astype(int)
for y0 in ys:
    r = inpaint_region(img, hole, 0, y0, Wd, Wd)
    wy = np.minimum(np.arange(Wd) + 1, Wd - np.arange(Wd)).astype(np.float32)
    wy = np.minimum(wy, 160) / 160.0
    wgt = np.tile(wy[:, None, None], (1, Wd, 1))
    acc[y0:y0 + Wd] += r * wgt; wacc[y0:y0 + Wd] += wgt
mid = acc / np.maximum(wacc, 1e-6)
plate = np.where(hole[..., None], mid, img)
print('crops', time.time() - t)
cv2.imwrite(W + 'plate_mid.png', cv2.cvtColor((plate * 255 + 0.5).astype(np.uint8), cv2.COLOR_RGB2BGR))

# 3) native-res ring refinement: re-inpaint only the band next to real pixels,
#    using the deep fill as context, so the revealed edges are sharp.
dist = ndi.distance_transform_edt(hole)
for band, step in ((90, 384),):
    ring = hole & (dist < band)
    out = plate.copy()
    acc = np.zeros_like(img); wacc = np.zeros((H, Wd, 1), np.float32)
    T = 512
    xs = sorted(set(list(range(0, Wd - T, step)) + [Wd - T]))
    ysr = sorted(set(list(range(0, H - T, step)) + [H - T]))
    win = np.minimum(np.arange(T) + 1, T - np.arange(T)).astype(np.float32)
    win = np.minimum(win, 64) / 64.0
    w2 = (win[:, None] * win[None, :])[..., None]
    for y0 in ysr:
        for x0 in xs:
            if not ring[y0:y0 + T, x0:x0 + T].any(): continue
            r = inpaint512(plate[y0:y0 + T, x0:x0 + T], ring[y0:y0 + T, x0:x0 + T])
            acc[y0:y0 + T, x0:x0 + T] += r * w2; wacc[y0:y0 + T, x0:x0 + T] += w2
    fine = acc / np.maximum(wacc, 1e-6)
    # blend: full fine at the hole boundary, fading to the deep fill
    a = np.clip(1.0 - (dist - band * 0.55) / (band * 0.45), 0, 1)[..., None] * (wacc > 0)
    plate = np.where(hole[..., None], fine * a + plate * (1 - a), img)
print('ring', time.time() - t)

# feather the seam between original and inpainted pixels
soft = cv2.GaussianBlur(hole.astype(np.float32), (0, 0), 2.0)[..., None]
plate = img * (1 - soft) + plate * soft
plate = np.where(hole[..., None], plate, img * (1 - soft) + plate * soft)
np.save(W + 'plate.npy', plate.astype(np.float32))
np.save(W + 'hole.npy', hole)
cv2.imwrite(W + 'plate.png', cv2.cvtColor((plate * 255 + 0.5).astype(np.uint8), cv2.COLOR_RGB2BGR))
p = np.hstack([img, plate])
p = cv2.resize(p, None, fx=0.6, fy=0.6, interpolation=cv2.INTER_AREA)
cv2.imwrite(W + 'prev2.jpg', cv2.cvtColor((p * 255).astype(np.uint8), cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 88])
