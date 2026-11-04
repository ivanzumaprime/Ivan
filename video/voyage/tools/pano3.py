"""Extracts the aerial view seen through the airplane window (image 3) as its own texture:
the window's rounded corners / frame bleed are filled with LaMa, then composited at x4.
The renderer projects it at infinity (by view direction) for a parallax-correct exterior."""
import numpy as np, onnxruntime as ort, cv2, json
from PIL import Image
from scipy import ndimage as nd

lama = ort.InferenceSession('tools/models/lama.onnx', providers=['CPUExecutionProvider'])
x4 = np.asarray(Image.open('assets/img3_x4.png').convert('RGB'), np.float32) / 255
fx = np.asarray(Image.open('assets/fx3.png'), np.float32) / 255
H, W = fx.shape[:2]
ext = nd.binary_erosion(fx[..., 0] > 0.5, iterations=4)
ys, xs = np.where(ext)
x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
small = cv2.resize(x4, (W, H), interpolation=cv2.INTER_AREA)[y0:y1, x0:x1]
hole = (~ext[y0:y1, x0:x1]).astype(np.float32)
h, w = hole.shape
# LaMa on a 512-wide version (tiles vertically)
s = 512 / w; hh = int(round(h * s / 8) * 8)
im = cv2.resize(small, (512, hh), interpolation=cv2.INTER_CUBIC)
mk = (cv2.resize(hole, (512, hh), interpolation=cv2.INTER_NEAREST) > .5).astype(np.float32)
mk = nd.binary_dilation(mk > .5, iterations=3).astype(np.float32)
res = np.zeros_like(im); acc = np.zeros((hh, 512, 1), np.float32)
for y in sorted(set(list(range(0, hh - 512 + 1, 256)) + [hh - 512])):
    o = lama.run(None, {'image': im[y:y + 512].transpose(2, 0, 1)[None], 'mask': mk[y:y + 512][None, None]})[0][0].transpose(1, 2, 0)
    if o.max() > 2: o = o / 255.
    res[y:y + 512] += o; acc[y:y + 512] += 1
res = res / acc
X0, X1, Y0, Y1 = x0 * 4, x1 * 4, y0 * 4, y1 * 4
crop = x4[Y0:Y1, X0:X1]
fill = cv2.resize(res, (crop.shape[1], crop.shape[0]), interpolation=cv2.INTER_CUBIC)
m4 = cv2.resize(cv2.GaussianBlur(mk, (0, 0), 2), (crop.shape[1], crop.shape[0]), interpolation=cv2.INTER_LINEAR)[..., None]
out = crop * (1 - m4) + fill * m4
Image.fromarray((np.clip(out, 0, 1) * 255 + .5).astype(np.uint8)).save('assets/pano3.jpg', quality=94)
meta = {'u0': x0 / W, 'v0': y0 / H, 'uw': (x1 - x0) / W, 'vh': (y1 - y0) / H}
json.dump(meta, open('assets/pano3.json', 'w')); print(meta, out.shape)
