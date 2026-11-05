# Depth Anything V2 Large -> relative disparity maps (float32, same size as input, ~[0,1], 1 = near).
# Usage: python depth.py <out_dir> <img1> [img2 ...]   (output name = input basename .npy)
import sys, os, numpy as np, torch
import torch.nn.functional as F
from PIL import Image
from transformers import AutoModelForDepthEstimation

torch.set_num_threads(4)
model = AutoModelForDepthEstimation.from_pretrained("depth-anything/Depth-Anything-V2-Large-hf").eval()
MEAN = torch.tensor([0.485, 0.456, 0.406]).view(1, 3, 1, 1)
STD = torch.tensor([0.229, 0.224, 0.225]).view(1, 3, 1, 1)

def infer(im, long_side=980, tta=False):
    W, H = im.size
    s = long_side / max(W, H)
    w, h = max(14, round(W * s / 14) * 14), max(14, round(H * s / 14) * 14)
    x = torch.from_numpy(np.asarray(im.convert("RGB").resize((w, h), Image.BICUBIC)).astype(np.float32) / 255).permute(2, 0, 1)[None]
    x = (x - MEAN) / STD
    with torch.no_grad():
        d = model(pixel_values=x).predicted_depth[:, None]
        if tta:
            d2 = model(pixel_values=torch.flip(x, [3])).predicted_depth[:, None]
            d = 0.5 * (d + torch.flip(d2, [3]))
    d = F.interpolate(d, size=(H, W), mode="bicubic", align_corners=False)[0, 0].numpy()
    return d

if __name__ == "__main__":
  out = sys.argv[1]
  os.makedirs(out, exist_ok=True)
  for p in sys.argv[2:]:
      d = infer(Image.open(p))
      np.save(os.path.join(out, os.path.splitext(os.path.basename(p))[0] + ".npy"), d.astype(np.float32))
      v = (d - np.percentile(d, 0.5)) / (np.percentile(d, 99.5) - np.percentile(d, 0.5))
      Image.fromarray((np.clip(v, 0, 1) * 255).astype(np.uint8)).save(os.path.join(out, os.path.splitext(os.path.basename(p))[0] + "_viz.png"))
      print(p, d.min(), d.max(), flush=True)
