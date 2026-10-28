# Decodes the source frames, computes a BiRefNet person matte per frame and
# the mask of the burned-in caption.  Usage: prep.py <input.mp4> <work_dir>
import os
import subprocess
import sys

import cv2
import numpy as np
from PIL import Image

from timeline import W, H, CAPTION_FRAMES

src, work = sys.argv[1:3]
fp = os.path.join(work, 'frames.npy')
if not os.path.exists(fp):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', src, '-f', 'rawvideo',
                          '-pix_fmt', 'rgb24', '-'], capture_output=True, check=True).stdout
    np.save(fp, np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3))
frames = np.load(fp, mmap_mode='r')

# Caption: static white text over a moving background -> low temporal variance.
seq = np.array(frames[CAPTION_FRAMES.start:CAPTION_FRAMES.stop]).astype(np.float32)
y0, y1, x0, x1 = 560, 700, 190, 530
c = seq[:, y0:y1, x0:x1]
std, lum = c.std(0).mean(-1), c.mean(0).mean(-1)
core = ((std < 10) & (lum > 150)).astype(np.uint8)
emoji = np.zeros_like(core)
emoji[75:140, 245:330] = std[75:140, 245:330] < 14
m = cv2.dilate(core | emoji, np.ones((3, 3), np.uint8), iterations=5)
m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
full = np.zeros((H, W), np.uint8)
full[y0:y1, x0:x1] = m * 255
cv2.imwrite(os.path.join(work, 'textmask.png'), full)

from rembg import new_session, remove  # noqa: E402  (slow import)
session = new_session('birefnet-general-lite')
for i in range(len(frames)):
    p = os.path.join(work, 'masks', f'{i:04d}.png')
    if not os.path.exists(p):
        remove(Image.fromarray(np.array(frames[i])), session=session, only_mask=True).save(p)
