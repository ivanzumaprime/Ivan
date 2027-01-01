#!/usr/bin/env python3
"""Textures du globe (terres Natural Earth, domaine public, paquet npm world-atlas) + écusson de l'OM → a/globe.js, a/ecusson.js (base64, lisibles par WebGL en file://).
Usage (dossier projet) : python3 src/globe.py <dossier node_modules>"""
import sys,json,io,base64,numpy as np,cv2
from PIL import Image,ImageDraw
NM=sys.argv[1];T=json.load(open(NM+'/world-atlas/countries-50m.json'));tr=T['transform'];W,H,SS=4096,2048,2
A=[np.cumsum(np.array(a),0)*tr['scale']+tr['translate'] for a in T['arcs']]
ASIE={4,51,31,48,50,64,96,116,156,268,356,360,364,368,376,392,400,398,408,410,414,417,418,422,458,462,496,104,524,512,586,275,608,634,682,702,144,760,158,762,764,626,792,795,784,860,704,887,344,446}
def ring(r):
  o=[]
  for k in r:
    q=A[k] if k>=0 else A[~k][::-1];o.append(q if not o else q[1:])
  return np.concatenate(o)
def peint(sel):
  m=Image.new('L',(W*SS,H*SS),0);d=ImageDraw.Draw(m)
  for g in T['objects']['countries']['geometries']:
    if not sel(g):continue
    for rs in (g['arcs'] if g['type']=='MultiPolygon' else [g['arcs']]):
      for j,r in enumerate(rs):
        q=ring(r);d.polygon([((x+180)/360*W*SS,(90-y)/180*H*SS) for x,y in q],fill=0 if j else 255)
  return cv2.resize(np.asarray(m),(W,H),interpolation=cv2.INTER_AREA).astype('f')/255
idn=lambda g:int(g.get('id') or 0)
terre=peint(lambda g:True);asie=peint(lambda g:idn(g) in ASIE);rus=peint(lambda g:idn(g)==643);lon=np.linspace(-180,180,W)
asie=np.maximum(asie,rus*(((lon>60)|(lon<-168))[None]));asie=cv2.morphologyEx(asie,cv2.MORPH_CLOSE,np.ones((5,5)))
mer=np.array([190,104,26],'f');sol=np.array([206,232,242],'f') # BGR
im=mer*(1-terre[...,None])+sol*terre[...,None];hal=cv2.GaussianBlur(terre,(0,0),14)*(1-terre);im+=hal[...,None]*np.array([40,46,30])
g=np.zeros((H,W),'uint8')
for k in range(0,360,15):cv2.line(g,(k*W//360,0),(k*W//360,H),255,2,cv2.LINE_AA)
for k in range(0,180,15):cv2.line(g,(0,k*H//180),(W,k*H//180),255,2,cv2.LINE_AA)
im=im*(1-g[...,None]/255*.16)+255*g[...,None]/255*.16
b64=lambda a,f,m:f'data:{m};base64,'+base64.b64encode(cv2.imencode(f,a)[1].tobytes()).decode()
or_=np.zeros((H,W,4),'f');or_[...,:3]=np.array([22,176,255]);or_[...,3]=asie*255;bord=cv2.erode((asie>.5).astype('uint8'),np.ones((9,9)));or_[...,:3]=np.where(bord[...,None]>0,or_[...,:3],np.array([255,255,255]))
open('a/globe.js','w').write('window.GLOBE='+json.dumps(dict(base=b64(im.clip(0,255).astype('uint8'),'.jpg','image/jpeg'),asie=b64(or_.clip(0,255).astype('uint8'),'.png','image/png')))+';')
q=Image.open('../2026-12-08-rush0473/a/om.png').convert('RGBA');q.thumbnail((640,640));b=io.BytesIO();q.save(b,'PNG');open('a/ecusson.js','w').write('window.ECUSSON="data:image/png;base64,'+base64.b64encode(b.getvalue()).decode()+'";')
print('globe ok',im.shape,round(float(asie.mean()),3),'écusson',q.size)
