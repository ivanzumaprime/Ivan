#!/usr/bin/env python3
"""Carte papier (terres seulement, données Natural Earth du domaine public via le paquet npm world-atlas dans /tmp/fonts) → a/carte.jpg + carte.js (points du trajet)."""
import json,numpy as np,cv2
from PIL import Image,ImageDraw,ImageFont
T=json.load(open('/tmp/fonts/node_modules/world-atlas/land-50m.json'));tr=T['transform'];A=[]
for a in T['arcs']:
  p=np.cumsum(np.array(a),0)*tr['scale']+tr['translate'];A.append(p)
def ring(r):
  o=[]
  for k in r:
    q=A[k] if k>=0 else A[~k][::-1];o.append(q if not o else q[1:])
  return np.concatenate(o)
s=20.0;L0,L1,LA1,LA0=-30,152,70,-40;SS=2
mer=lambda la:np.log(np.tan(np.pi/4+np.radians(la)/2))*180/np.pi
W=int((L1-L0)*s);H=int((mer(LA1)-mer(LA0))*s)
P=lambda lo,la:((np.asarray(lo)-L0)*s,(mer(LA1)-mer(np.asarray(la)))*s)
m=Image.new('L',(W*SS,H*SS),0);d=ImageDraw.Draw(m)
def poly(rs):
  for j,r in enumerate(rs):
    q=ring(r).copy();q[:,0]=np.unwrap(q[:,0],period=360)
    for o in (-360,0,360):
      if q[:,0].max()+o<L0 or q[:,0].min()+o>L1:continue
      x,y=P(q[:,0]+o,np.clip(q[:,1],-80,84));d.polygon([(a*SS,b*SS) for a,b in zip(x,y)],fill=255 if j==0 else 0)
for g in T['objects']['land']['geometries']:
  for rs in (g['arcs'] if g['type']=='MultiPolygon' else [g['arcs']]):poly(rs)
m=cv2.resize(np.asarray(m),(W,H),interpolation=cv2.INTER_AREA).astype('f')/255
rng=np.random.default_rng(4);n=sum(cv2.resize(rng.normal(0,1,(H//k+2,W//k+2)).astype('f'),(W,H),interpolation=cv2.INTER_CUBIC)*a for k,a in ((180,1.),(60,.6),(14,.35),(3,.35)))
mer_=np.array([196,214,206],'f')[::-1];ter=np.array([244,231,201],'f')[::-1]
im=mer_*(1-m[...,None])+ter*m[...,None]
# côte : trait brun + halo clair dans la mer (style carte ancienne)
e=cv2.GaussianBlur(m,(0,0),9);im+=((e*(1-m))*46)[...,None];g=cv2.morphologyEx((m>.5).astype('uint8'),cv2.MORPH_GRADIENT,np.ones((3,3),'uint8')).astype('f');g=cv2.GaussianBlur(g,(0,0),.8)[...,None]*.95;im=im*(1-g)+np.array([78,104,132],'f')*g
gr=np.zeros((H,W),'uint8')  # méridiens et parallèles
for lo in range(-30,160,10):x=int(P(lo,0)[0]);cv2.line(gr,(x,0),(x,H),255,1,cv2.LINE_AA)
for la in range(-40,71,10):y=int(P(0,la)[1]);cv2.line(gr,(0,y),(W,y),255,1,cv2.LINE_AA)
im=im*(1-gr[...,None]/255*.22)+np.array([110,120,130],'f')*gr[...,None]/255*.22
pil=Image.fromarray(im.clip(0,255).astype('uint8')[:,:,::-1]);dd=ImageDraw.Draw(pil,'RGBA')
def nom(t,lo,la,f,esp,c=(122,92,58,235)):
  F=ImageFont.truetype('/usr/share/fonts/truetype/google-fonts/ofl/cardo/Cardo-Bold.ttf',f);w=sum(dd.textlength(ch,font=F) for ch in t)+esp*(len(t)-1);x,y=P(lo,la);x-=w/2
  for ch in t:dd.text((x,y),ch,font=F,fill=c,anchor='lm');x+=dd.textlength(ch,font=F)+esp
nom('EUROPE',17,52.5,64,26);nom('AFRIQUE',16,16,96,44);nom('ASIE',93,41,190,104,(150,40,36,240));nom('OCÉAN INDIEN',74,-4,46,18,(86,116,118,220));nom('INDE',78.5,22,40,14);nom('CHINE',106,31.0,44,20)
im=np.asarray(pil)[:,:,::-1].astype('f');im*=(1+.022*n)[...,None]
for x in range(0,W,360):   # plis
  k=np.arange(W)-x;f=(-.13*np.exp(-(k/5.)**2)+.07*np.exp(-((k-9)/8.)**2)+.035*np.where(k>0,np.exp(-np.abs(k)/120.),-np.exp(-np.abs(k)/120.)));im*=(1+f)[None,:,None]
for y in range(300,H,640):
  k=np.arange(H)-y;f=(-.10*np.exp(-(k/5.)**2)+.06*np.exp(-((k-9)/8.)**2)+.025*np.where(k>0,np.exp(-np.abs(k)/160.),-np.exp(-np.abs(k)/160.)));im*=(1+f)[:,None,None]
cv2.imwrite('a/carte.jpg',im.clip(0,255).astype('uint8'),[1,92])
a=P(2.35,48.85);b=P(103.5,14.5);open('carte.js','w').write('const CARTE=%s;'%json.dumps(dict(w=W,h=H,a=[float(v) for v in a],b=[float(v) for v in b])));print('carte',W,H)
