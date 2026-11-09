"""Builds the layered plates the composition animates.

source.png + players.png (cutout)  ->  plate.jpg, stadium.jpg, field.png, contour.json
Plate space = the source image padded so the camera can pull wider than the photo.
"""
import json
import cv2
import numpy as np

PAD_L, PAD_R, PAD_T, PAD_B = 300, 300, 420, 160

src = cv2.imread("assets/source.png")
cut = cv2.imread("assets/players.png", cv2.IMREAD_UNCHANGED)
H, W = src.shape[:2]
alpha = cut[:, :, 3]

# --- 1. background with the players painted out -------------------------------------------
hole = cv2.dilate((alpha > 8).astype(np.uint8) * 255, np.ones((31, 31), np.uint8))
# The stadium is built in horizontal bands (tiers, boards, touchline), so each row of the hole
# is bridged between the real pixels on its left and right: the horizon stays a straight line.
valid = hole == 0
srcf = src.astype(np.float32)
fill = srcf.copy()
xs = np.arange(W)
for y in range(H):
    v = valid[y]
    if v.all():
        continue
    if not v.any():
        fill[y] = fill[y - 1]
        continue
    for c in range(3):
        fill[y, :, c] = np.interp(xs, xs[v], cv2.blur(srcf[y:y + 1, :, c], (9, 1))[0][v])
fill = cv2.GaussianBlur(fill, (0, 0), sigmaX=9, sigmaY=2.5)
# close to the hole's rim a diffusion fill continues the local surroundings better than the
# row bridge does, and the rim is the only part parallax ever uncovers
small = cv2.resize(src, (W // 3, H // 3), interpolation=cv2.INTER_AREA)
small_hole = cv2.resize(hole, (W // 3, H // 3), interpolation=cv2.INTER_NEAREST)
local = cv2.inpaint(small, small_hole, 5, cv2.INPAINT_TELEA)
local = cv2.resize(cv2.GaussianBlur(local, (0, 0), 2), (W, H), interpolation=cv2.INTER_CUBIC).astype(np.float32)
depth = cv2.distanceTransform((hole > 0).astype(np.uint8), cv2.DIST_L2, 5)
rim = np.clip(1.0 - (depth - 60.0) / 70.0, 0, 1)[:, :, None]
fill = local * rim + fill * (1 - rim)
rng = np.random.default_rng(7)
fill = np.clip(fill + rng.normal(0, 3.0, fill.shape), 0, 255)
feather = cv2.GaussianBlur(hole, (0, 0), 6).astype(np.float32)[:, :, None] / 255.0
clean = (src * (1 - feather) + fill * feather).astype(np.uint8)

plate = cv2.copyMakeBorder(clean, PAD_T, PAD_B, PAD_L, PAD_R, cv2.BORDER_REFLECT_101).astype(np.float32)
PH0, PW0 = plate.shape[:2]
soft = cv2.GaussianBlur(plate, (0, 0), 14)
xx = np.arange(PW0, dtype=np.float32)
side = np.clip(np.maximum(PAD_L - xx, xx - (PAD_L + W - 1)) / 140.0, 0, 1)[None, :, None]
plate = plate * (1 - side) + soft * side
yy = np.arange(PH0, dtype=np.float32)
sky = np.clip((PAD_T - yy) / 300.0, 0, 1)[:, None, None] ** 0.8
night = np.array([58, 22, 12], np.float32)  # BGR navy
plate = plate * (1 - sky) + night * sky
plate = np.clip(plate, 0, 255).astype(np.uint8)
# the pitch plate keeps the contact shadows under the boots: original pixels inside the photo
pitch = plate.copy()
keep = cv2.GaussianBlur(cv2.dilate((alpha > 8).astype(np.uint8) * 255, np.ones((61, 61), np.uint8)), (0, 0), 14)
keep = keep.astype(np.float32)[:, :, None] / 255.0
region = pitch[PAD_T:PAD_T + H, PAD_L:PAD_L + W]
pitch[PAD_T:PAD_T + H, PAD_L:PAD_L + W] = (src * keep + region * (1 - keep)).astype(np.uint8)
cv2.imwrite("assets/plate.jpg", pitch, [cv2.IMWRITE_JPEG_QUALITY, 90])
cv2.imwrite("assets/stadium.jpg", cv2.GaussianBlur(plate, (0, 0), 2.2), [cv2.IMWRITE_JPEG_QUALITY, 88])

# --- 2. distance field: R = distance outside, G = distance inside, B = matte ---------------
matte = cv2.copyMakeBorder(alpha, PAD_T, PAD_B, PAD_L, PAD_R, cv2.BORDER_CONSTANT, value=0)
solid = (matte > 127).astype(np.uint8)
d_out = cv2.distanceTransform(1 - solid, cv2.DIST_L2, 5)
d_in = cv2.distanceTransform(solid, cv2.DIST_L2, 5)
field = np.dstack([
    matte,                                     # B
    np.clip(d_in * 4.0, 0, 255),               # G  (0..64 px)
    np.clip(d_out, 0, 255),                    # R  (0..255 px)
]).astype(np.uint8)
PH, PW = matte.shape
field = cv2.resize(field, (PW // 2, PH // 2), interpolation=cv2.INTER_AREA)
cv2.imwrite("assets/field.png", field)

# --- 3. silhouette contour + outward normals ------------------------------------------------
smooth = cv2.GaussianBlur(matte, (0, 0), 3)
cs, _ = cv2.findContours((smooth > 127).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
outer = max(cs, key=cv2.contourArea)[:, 0, :].astype(np.float32)
step = 6
pts = outer[::step]
gx = cv2.Sobel(cv2.GaussianBlur(d_out - d_in, (0, 0), 4), cv2.CV_32F, 1, 0)
gy = cv2.Sobel(cv2.GaussianBlur(d_out - d_in, (0, 0), 4), cv2.CV_32F, 0, 1)
anchors = []
for x, y in pts[::4]:
    nx, ny = gx[int(y), int(x)], gy[int(y), int(x)]
    n = float(np.hypot(nx, ny)) or 1.0
    anchors.append([round(float(x), 1), round(float(y), 1), round(float(nx / n), 3), round(float(ny / n), 3)])
d = "M" + " L".join(f"{x:.1f} {y:.1f}" for x, y in pts) + " Z"
json.dump({"plate": [PW, PH], "pad": [PAD_L, PAD_T], "image": [W, H], "path": d, "anchors": anchors},
          open("assets/contour.json", "w"))
print("plate", PW, PH, "contour pts", len(pts), "anchors", len(anchors))
