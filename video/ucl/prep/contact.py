# Contact sheet of rendered frames: python contact.py <out.jpg> <cols> <png...>
import sys
from PIL import Image, ImageDraw
out, cols, files = sys.argv[1], int(sys.argv[2]), sys.argv[3:]
tw = int(sys.argv[0] and 270)
ims = []
for f in files:
    im = Image.open(f).convert('RGB'); im.thumbnail((tw, tw * 2))
    d = ImageDraw.Draw(im); name = f.split('/')[-1].replace('.png', '')
    d.rectangle([0, 0, 60, 14], fill=(0, 0, 0)); d.text((2, 1), name, fill=(255, 255, 0))
    ims.append(im)
rows = (len(ims) + cols - 1) // cols
W, H = ims[0].size
sheet = Image.new('RGB', (cols * W + (cols - 1) * 4, rows * H + (rows - 1) * 4), (40, 40, 40))
for k, im in enumerate(ims):
    sheet.paste(im, ((k % cols) * (W + 4), (k // cols) * (H + 4)))
sheet.save(out, quality=88)
