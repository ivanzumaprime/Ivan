# Offline layer extraction for celebration.js (run once; the results live in ../assets).
#
#   1_matte_depth.py  matte of the players (BiRefNet) + depth of the picture (Depth Anything V2)
#   2_clean_plate.py  the stadium re-painted behind the players (LaMa, coarse -> crops -> edge ring)
#   upscale.py        2x super-resolution of the source and of the plate (Real-ESRGAN x4, saved at 2x)
#   3_layers.py       per-layer depth, normal map, matte helpers, floodlight + crowd-flash points
#   4_textures.py     final colour textures
#
# Every script takes a work directory holding models/ (ONNX files from Hugging Face:
# onnx-community/BiRefNet-ONNX, onnx-community/depth-anything-v2-large, Carve/LaMa-ONNX,
# imgdesignart/realesrgan-x4-onnx) and work/, plus the source image. All inference runs on CPU.
#
# Step 1: matte (BiRefNet) + depth (Depth Anything V2) for the source image.
import sys, time
import numpy as np, cv2, onnxruntime as ort

S = sys.argv[1]            # scratchpad
SRC = sys.argv[2]          # source image
M = S + '/models/'
W = S + '/work/'

img = cv2.imread(SRC, cv2.IMREAD_COLOR)
H, Wd = img.shape[:2]
rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
mean = np.array([0.485, 0.456, 0.406], np.float32)
std = np.array([0.229, 0.224, 0.225], np.float32)

so = ort.SessionOptions()
so.intra_op_num_threads = 4


def run_matte(rgb):
    s = ort.InferenceSession(M + 'birefnet.onnx', so, providers=['CPUExecutionProvider'])
    i = s.get_inputs()[0]
    print('birefnet in', i.name, i.shape, [o.name for o in s.get_outputs()])
    x = cv2.resize(rgb, (1024, 1024), interpolation=cv2.INTER_AREA)
    x = ((x - mean) / std).transpose(2, 0, 1)[None].astype(np.float32)
    t = time.time()
    y = s.run(None, {i.name: x})[-1]
    print('birefnet', time.time() - t, y.shape, y.min(), y.max())
    y = 1 / (1 + np.exp(-y[0, 0]))
    return cv2.resize(y, (rgb.shape[1], rgb.shape[0]), interpolation=cv2.INTER_CUBIC).clip(0, 1)


def run_depth(rgb, w=770, h=1372):
    s = ort.InferenceSession(M + 'depth_large.onnx', so, providers=['CPUExecutionProvider'])
    i = s.get_inputs()[0]
    print('depth in', i.name, i.shape)
    x = cv2.resize(rgb, (w, h), interpolation=cv2.INTER_CUBIC)
    x = ((x - mean) / std).transpose(2, 0, 1)[None].astype(np.float32)
    t = time.time()
    y = s.run(None, {i.name: x})[0]
    print('depth', time.time() - t, y.shape, y.min(), y.max())
    y = y.reshape(y.shape[-2], y.shape[-1])
    return cv2.resize(y, (rgb.shape[1], rgb.shape[0]), interpolation=cv2.INTER_CUBIC)


if __name__ == '__main__':
    what = sys.argv[3]
    if what == 'matte':
        m = run_matte(rgb)
        np.save(W + 'matte.npy', m.astype(np.float32))
        cv2.imwrite(W + 'matte.png', (m * 255).astype(np.uint8))
    elif what == 'depth':
        d = run_depth(rgb)
        np.save(W + 'depth_raw.npy', d.astype(np.float32))
        dn = (d - d.min()) / (d.max() - d.min())
        cv2.imwrite(W + 'depth.png', (dn * 255).astype(np.uint8))
