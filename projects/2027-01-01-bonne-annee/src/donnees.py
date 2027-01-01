#!/usr/bin/env python3
"""Petites données des scènes 3D → a/ : calques articulés du perso (script de noel-parodie), vignettes des semaines et des pochettes (têtes de son perso), contours de l'écusson de l'OM.
Usage (dossier projet) : python3 src/donnees.py"""
import os,io,json,base64,shutil,subprocess
from PIL import Image
os.makedirs('a',exist_ok=True);shutil.copy('../../assets/perso/perso_micro.png','a/perso.png');subprocess.run(['python3','../2026-12-25-noel-parodie/src/perso.py'],check=True)
def b64(f,seuil):
  im=Image.open(f).convert('RGBA');im=im.crop(im.getchannel('A').point(lambda v:255 if v>seuil else 0).getbbox());im.thumbnail((420,420),Image.LANCZOS);b=io.BytesIO();im.save(b,'PNG');return 'data:image/png;base64,'+base64.b64encode(b.getvalue()).decode()
open('a/perso3d.js','w').write('window.TETE="%s";\nwindow.TETE2="%s";\nwindow.OMC=%s;\n'%(b64('../2026-12-01-regle-hors-jeu/a/headA.png',0),b64('a/p_tete5.png',40),json.dumps(json.load(open('src/om_contours.json')))));print('OK')
