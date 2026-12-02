#!/usr/bin/env python3
"""Génère des visuels de TEST neutres (aucune vraie personne, aucun vrai logo) pour la démo du skill.
En montage réel, ces fichiers sont remplacés par les images fournies par Ivan."""
import os, math
from PIL import Image, ImageDraw, ImageFilter
os.makedirs('a', exist_ok=True); os.makedirs('fr', exist_ok=True)
W, H = 1080, 1920

def font(sz):
    from PIL import ImageFont
    for p in ['/usr/share/fonts/truetype/google-fonts/ofl/anton/Anton-Regular.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf']:
        if os.path.exists(p): return ImageFont.truetype(p, sz)
    return ImageFont.load_default()

# facecam factice : pièce + silhouette (tête centrée vers (525, 760) comme les rushes d'Ivan)
cam = Image.new('RGB', (W, H), (226, 214, 196)); d = ImageDraw.Draw(cam)
d.rectangle([0, 1250, W, H], fill=(205, 170, 130)); d.rectangle([60, 380, 300, 760], fill=(120, 150, 110), outline=(110, 70, 40), width=10)
d.ellipse([360, 470, 690, 1080], fill=(196, 150, 120)); d.ellipse([340, 430, 710, 700], fill=(40, 30, 25))
d.rounded_rectangle([120, 1150, 960, 1920], 160, fill=(30, 110, 150))
cam.filter(ImageFilter.GaussianBlur(1)).save('fr/0001.jpg', quality=92)

def logo(path, c1, c2, letter):
    im = Image.new('RGBA', (512, 512), (0, 0, 0, 0)); g = ImageDraw.Draw(im)
    g.polygon([(256, 20), (480, 90), (450, 330), (256, 492), (62, 330), (32, 90)], fill=c1, outline=(255, 255, 255), width=14)
    g.polygon([(256, 70), (420, 120), (400, 310), (256, 440)], fill=c2)
    f = font(230); w = g.textlength(letter, font=f); g.text((256 - w / 2, 110), letter, font=f, fill=(255, 255, 255), stroke_width=8, stroke_fill=(0, 0, 0))
    im.save(path)
logo('a/logo_a.png', (200, 30, 40), (150, 20, 30), 'A'); logo('a/logo_b.png', (20, 60, 170), (10, 40, 120), 'B')

# « joueur » détouré : silhouette générique
pl = Image.new('RGBA', (900, 1300), (0, 0, 0, 0)); g = ImageDraw.Draw(pl)
g.ellipse([330, 40, 570, 300], fill=(210, 160, 125)); g.rounded_rectangle([170, 280, 730, 1000], 140, fill=(230, 230, 235))
g.rectangle([300, 980, 430, 1300], fill=(30, 30, 40)); g.rectangle([470, 980, 600, 1300], fill=(30, 30, 40))
f = font(260); g.text((360, 430), '10', font=f, fill=(20, 40, 120))
pl.save('a/player.png')

# photo « d'équipe » / insert : dégradé stade + silhouettes
ph = Image.new('RGB', (W, H), (10, 40, 20)); g = ImageDraw.Draw(ph)
for y in range(H):
    v = y / H; g.line([(0, y), (W, y)], fill=(int(20 + 40 * v), int(60 + 90 * v), int(30 + 20 * v)))
for i in range(6):
    x = 90 + i * 160; g.ellipse([x, 760, x + 110, 870], fill=(200, 150, 120)); g.rounded_rectangle([x - 20, 860, x + 130, 1250], 40, fill=(200, 30, 40))
f = font(200); g.text((140, 180), 'DESASTRE', font=f, fill=(255, 255, 255), stroke_width=6, stroke_fill=(0, 0, 0))
ph.save('a/photo.jpg', quality=90)

# image en deux époques (pour splitPanels)
sp = Image.new('RGB', (W, H), (12, 14, 22)); g = ImageDraw.Draw(sp)
g.rectangle([0, 0, W, 900], fill=(25, 35, 70)); g.rectangle([0, 905, W, H], fill=(70, 20, 25))
f = font(140); g.text((80, 380), '2025', font=f, fill=(255, 212, 0)); g.text((80, 1300), '2026', font=f, fill=(255, 212, 0))
sp.save('a/split.jpg', quality=90)
print('assets de test OK')
