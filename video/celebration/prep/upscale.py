# Tiled 4x super-resolution (fixed 64x64 model input), saved at 2x.
import sys, time
import numpy as np, cv2, onnxruntime as ort
S, SRC, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
so = ort.SessionOptions(); so.intra_op_num_threads = int(sys.argv[4]) if len(sys.argv) > 4 else 3
s = ort.InferenceSession(S + '/models/esrgan_x4.onnx', so, providers=['CPUExecutionProvider'])
i = s.get_inputs()[0]
img = cv2.cvtColor(cv2.imread(SRC), cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
H, W = img.shape[:2]
T, P = 48, 8
pad = cv2.copyMakeBorder(img, P, P + T, P, P + T, cv2.BORDER_REFLECT_101)
out = np.zeros((H * 4, W * 4, 3), np.float32)
t0 = time.time(); n = 0
coords = [(y, x) for y in range(0, H, T) for x in range(0, W, T)]
B = 1 if isinstance(i.shape[0], int) else 8
print('in', i.shape, 'tiles', len(coords), 'batch', B, flush=True)
for b in range(0, len(coords), B):
    cs = coords[b:b + B]
    tiles = np.stack([pad[y:y + T + 2 * P, x:x + T + 2 * P].transpose(2, 0, 1) for y, x in cs]).astype(np.float32)
    r = s.run(None, {i.name: tiles})[0]
    for (y, x), rr in zip(cs, r):
        h, w = min(T, H - y), min(T, W - x)
        rr = rr.transpose(1, 2, 0)
        out[y * 4:(y + h) * 4, x * 4:(x + w) * 4] = rr[P * 4:(P + h) * 4, P * 4:(P + w) * 4]
    n += len(cs)
    if (b // B) % 10 == 0: print(n, round(time.time() - t0), flush=True)
out = out.clip(0, 1)
x2 = cv2.resize(out, (W * 2, H * 2), interpolation=cv2.INTER_AREA)
cv2.imwrite(OUT, cv2.cvtColor((x2 * 255 + 0.5).astype(np.uint8), cv2.COLOR_RGB2BGR))
print('done', time.time() - t0, flush=True)
