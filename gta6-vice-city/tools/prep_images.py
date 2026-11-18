"""Prépare les images du montage à partir des captures officielles Rockstar.
Usage : python3 -I tools/prep_images.py <dossier_captures_dézippé> <dossier_sortie>
Les recadrages (x0,y0,x1,y1) sont en pixels de la capture 3840x2160 d'origine
et sont reportés dans SOURCES.md."""
import sys, os
from PIL import Image, ImageFilter
SRC, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
VC = 'Places/Vice City/'; KE = 'Places/Leonida Keys/'

def load(p): return Image.open(os.path.join(SRC, p)).convert('RGB')

def save(im, name, q=90):
    im.save(os.path.join(OUT, name), quality=q, optimize=True)

def crop_up(p, box, size, name, sharpen=True):
    im = load(p).crop(box).resize(size, Image.LANCZOS)
    if sharpen: im = im.filter(ImageFilter.UnsharpMask(radius=2, percent=60, threshold=2))
    save(im, name)

def fit(p, w, name):
    im = load(p); im = im.resize((w, round(w * im.height / im.width)), Image.LANCZOS); save(im, name)

# --- Énigme : façade de la Sahara Arena (Vice_City_08) ---
MYST = (1840, 640, 2480, 1000)          # 640x360 -> x3
crop_up(VC + 'Vice_City_08.jpg', MYST, (1920, 1080), 'mystery.jpg')
# Plan large de la révélation, gardé en 4K pour partir du cadrage x3
fit(VC + 'Vice_City_08.jpg', 3840, 'vc08-wide.jpg')
# Indice 2 : contexte autoroute + gros plan panneau
crop_up(VC + 'Vice_City_08.jpg', (2380, 1100, 2900, 1392), (1920, 1078), 'clue2-context.jpg')
crop_up(VC + 'Vice_City_08.jpg', (2545, 1232, 2695, 1316), (1200, 672), 'clue2-sign.jpg')
# Indice 3 : écran de basket au coin de l'arène
crop_up(VC + 'Vice_City_08.jpg', (2540, 690, 2920, 940), (1520, 1000), 'clue3-board.jpg')
crop_up(VC + 'Vice_City_08.jpg', (2690, 800, 2810, 900), (720, 600), 'clue3-ball.jpg')
# Indice 1 : la baie et la grande roue (Vice_City_11)
fit(VC + 'Vice_City_11.jpg', 2880, 'clue1-bay.jpg')
# Fausse piste : néons de Vice Beach (Vice_City_06)
fit(VC + 'Vice_City_06.jpg', 1600, 'lead-vicebeach.jpg')
# Road trip
for f, n in [(KE+'Leonida_Keys_01.jpg','keys-01-bridge.jpg'), (KE+'Leonida_Keys_02.jpg','keys-02-iguana.jpg'),
             (KE+'Leonida_Keys_03.jpg','keys-03-anchor.jpg'), (KE+'Leonida_Keys_05.jpg','keys-05-boats.jpg'),
             (VC+'Vice_City_01.jpg','vc-01-sign.jpg'), (VC+'Vice_City_10.jpg','vc-10-towers.jpg'),
             (VC+'Vice_City_15.jpg','vc-15-marina.jpg'), (VC+'Vice_City_27.jpg','vc-27-night.jpg')]:
    fit(f, 2560, n)
print('ok')
# Révélation : gros plan de l'enseigne « sahara arena » (Vice_City_08)
crop_up(VC + 'Vice_City_08.jpg', (1400, 770, 1690, 900), (580, 260), 'reveal-name.jpg')
# Vignettes des trois indices pour la vérification finale
for src, n in [('clue1-bay.jpg', 'thumb-1.jpg'), ('clue2-sign.jpg', 'thumb-2.jpg'), ('clue3-board.jpg', 'thumb-3.jpg')]:
    im = Image.open(os.path.join(OUT, src)).convert('RGB'); im.thumbnail((640, 360), Image.LANCZOS); save(im, n)
# Conclusion : plan large adouci (fond derrière la question finale)
im = load(VC + 'Vice_City_08.jpg').resize((1920, 1080), Image.LANCZOS).filter(ImageFilter.GaussianBlur(14)); save(im, 'vc08-soft.jpg')
print('extra ok')
