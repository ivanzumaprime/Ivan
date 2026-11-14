# Step 4: final 2x colour textures (super-resolved source + plate) for sharp close-ups.
import sys
import numpy as np, cv2
from scipy import ndimage as ndi
S, OUT = sys.argv[1], sys.argv[2]
W = S + '/work/'
src = cv2.imread(W + 'src_x2.png').astype(np.float32) / 255.0
plate = cv2.imread(W + 'plate_x2.png')
matte = np.load(W + 'matte.npy')
H2, W2 = src.shape[:2]
m2 = cv2.resize(matte, (W2, H2), interpolation=cv2.INTER_CUBIC).clip(0, 1)
# push solid player colours outwards under the soft matte edge so no background halo travels with them
solid = cv2.erode((m2 > 0.96).astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool)
idx = ndi.distance_transform_edt(~solid, return_distances=False, return_indices=True)
ext = cv2.GaussianBlur(src[idx[0], idx[1]], (0, 0), 1.6)
w = np.clip((m2 - 0.55) / 0.41, 0, 1)[..., None]
fg = src * w + ext * (1 - w)
cv2.imwrite(OUT + '/fg.jpg', (fg * 255 + 0.5).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 94])
cv2.imwrite(OUT + '/plate.jpg', plate, [cv2.IMWRITE_JPEG_QUALITY, 93])
n = cv2.imread(OUT + '/normal.png')
if n is not None:
    cv2.imwrite(OUT + '/normal.jpg', n, [cv2.IMWRITE_JPEG_QUALITY, 93])
