# Solid label map (back->front order) next to the original, for mask QA.
import sys, os, numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from spec import SPEC
src, md, out = sys.argv[1], sys.argv[2], sys.argv[3]
COLORS = [(230,40,40),(40,200,40),(40,90,255),(255,210,0),(255,0,255),(0,230,230),(255,130,0),(150,70,255),(120,255,170),(255,255,255)]
for i in [int(a) for a in sys.argv[4:]]:
    im = np.asarray(Image.open(f"{src}/{i:02d}.png").convert("RGB")).astype(np.float32)
    lab = im * 0.25
    for k, (name, _) in enumerate(SPEC[i]):
        m = np.asarray(Image.open(f"{md}/{i:02d}_{name}.png")) > 127
        lab[m] = COLORS[k % len(COLORS)]
    both = np.concatenate([im, lab], 1).astype(np.uint8)
    Image.fromarray(both).resize((both.shape[1] // 2, both.shape[0] // 2)).save(f"{out}/qa_{i:02d}.jpg", quality=85)
