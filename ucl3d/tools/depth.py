# Monocular depth (Depth Anything V2, ONNX) for each source image.
import sys, numpy as np, cv2, onnxruntime as ort
model, src, out = sys.argv[1], sys.argv[2], sys.argv[3]
sess = ort.InferenceSession(model, providers=['CPUExecutionProvider'])
for i in range(1, 15):
    im = cv2.imread(f'{src}/{i:02d}.jpg')[:, :, ::-1]
    H, W = im.shape[:2]
    x = cv2.resize(im, (518, 924), interpolation=cv2.INTER_CUBIC).astype(np.float32) / 255
    x = (x - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]
    x = x.transpose(2, 0, 1)[None].astype(np.float32)
    d = sess.run(None, {'pixel_values': x})[0][0]
    d = cv2.resize(d, (W, H), interpolation=cv2.INTER_CUBIC)
    lo, hi = np.percentile(d, 1), np.percentile(d, 99.5)
    d = np.clip((d - lo) / (hi - lo), 0, 1)
    np.save(f'{out}/{i:02d}_depth.npy', d.astype(np.float32))
    cv2.imwrite(f'{out}/{i:02d}_depth_preview.jpg', (d * 255).astype(np.uint8))
    print(i, flush=True)
