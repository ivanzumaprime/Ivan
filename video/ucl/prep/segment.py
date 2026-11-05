# SAM2.1 (hiera-large) segmentation of every object listed in spec.py.
# Usage: python segment.py <src_dir> <out_dir> [image numbers...]
import sys, os, numpy as np, torch
from PIL import Image
from transformers import Sam2Model, Sam2Processor
sys.path.insert(0, os.path.dirname(__file__))
from spec import SPEC

torch.set_num_threads(4)
src, out = sys.argv[1], sys.argv[2]
ids = [int(a) for a in sys.argv[3:]] or sorted(SPEC)
os.makedirs(out, exist_ok=True)
proc = Sam2Processor.from_pretrained("facebook/sam2.1-hiera-large")
model = Sam2Model.from_pretrained("facebook/sam2.1-hiera-large").eval()
from skimage.morphology import remove_small_holes, remove_small_objects
def clean(m):
    m = remove_small_holes(m, 4000)
    return remove_small_objects(m, 300)
COLORS = [(255,60,60),(60,255,60),(60,120,255),(255,220,0),(255,0,255),(0,255,255),(255,140,0),(160,80,255),(120,255,180),(255,255,255)]

for i in ids:
    im = Image.open(f"{src}/{i:02d}.png").convert("RGB")
    base = proc(images=im, return_tensors="pt")
    with torch.no_grad():
        emb = model.get_image_embeddings(base["pixel_values"])
    over = np.asarray(im).astype(np.float32)
    for k, (name, prompts) in enumerate(SPEC[i]):
        m_all = np.zeros((im.height, im.width), bool)
        for p in prompts:
            pts = p["pos"] + p["neg"]
            lab = [1] * len(p["pos"]) + [0] * len(p["neg"])
            kw = dict(images=im, input_boxes=[[p["box"]]], return_tensors="pt")
            if pts:
                kw["input_points"] = [[pts]]
                kw["input_labels"] = [[lab]]
            inp = proc(**kw)
            with torch.no_grad():
                o = model(image_embeddings=emb, input_points=inp.get("input_points"), input_labels=inp.get("input_labels"),
                          input_boxes=inp["input_boxes"], multimask_output=False)
            m = proc.post_process_masks(o.pred_masks.cpu(), inp["original_sizes"], binarize=True,
                                        max_hole_area=200, max_sprinkle_area=100)[0]
            m_all |= m.reshape(-1, im.height, im.width)[0].numpy().astype(bool)
        m_all = clean(m_all)
        Image.fromarray((m_all * 255).astype(np.uint8)).save(f"{out}/{i:02d}_{name}.png")
        c = np.array(COLORS[k % len(COLORS)], np.float32)
        over[m_all] = over[m_all] * 0.45 + c * 0.55
        print(i, name, int(m_all.sum()), flush=True)
    Image.fromarray(over.astype(np.uint8)).resize((im.width // 2, im.height // 2)).save(f"{out}/ov_{i:02d}.jpg", quality=85)
