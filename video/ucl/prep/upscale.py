# Upscale source images 4x with Real-ESRGAN anime-6B, then resample to 2x (1882x3344).
import sys, glob, os, numpy as np, torch, spandrel, time
from safetensors.torch import load_file
from PIL import Image
torch.set_num_threads(4)
sd = load_file(glob.glob('/root/.cache/huggingface/hub/models--hlky--RealESRGAN_x4plus_anime_6B/snapshots/*/diffusion_pytorch_model.safetensors')[0])
model = spandrel.ModelLoader().load_from_state_dict(sd).eval()
src, dst = sys.argv[1], sys.argv[2]
os.makedirs(dst, exist_ok=True)
names = sys.argv[3:] or sorted(os.path.basename(p) for p in glob.glob(src + '/*.png'))
T, P = 192, 16
for n in names:
    out_path = os.path.join(dst, n)
    if os.path.exists(out_path): continue
    t0 = time.time()
    im = np.asarray(Image.open(os.path.join(src, n)).convert('RGB')).astype(np.float32) / 255
    H, W, _ = im.shape
    x = torch.from_numpy(im).permute(2, 0, 1)[None]
    out = torch.zeros(1, 3, H * 4, W * 4)
    with torch.no_grad():
        for y0 in range(0, H, T):
            for x0 in range(0, W, T):
                ya, xa = max(0, y0 - P), max(0, x0 - P)
                yb, xb = min(H, y0 + T + P), min(W, x0 + T + P)
                o = model(x[:, :, ya:yb, xa:xb]).clamp(0, 1)
                ty, tx = min(T, H - y0), min(T, W - x0)
                out[:, :, y0*4:(y0+ty)*4, x0*4:(x0+tx)*4] = o[:, :, (y0-ya)*4:(y0-ya+ty)*4, (x0-xa)*4:(x0-xa+tx)*4]
    o = (out[0].permute(1, 2, 0).numpy() * 255 + 0.5).astype(np.uint8)
    Image.fromarray(o).resize((W * 2, H * 2), Image.LANCZOS).save(out_path)
    print(n, W * 2, H * 2, '%.1fs' % (time.time() - t0), flush=True)
