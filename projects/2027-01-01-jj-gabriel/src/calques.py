#!/usr/bin/env python3
"""Calques des trois images d'Ivan. Usage (dossier projet) : calques.py <tunnel CR7+Gabriel> <détourage RVM tunnel.png> <Ballon d'Or> <détourage RVM ballon.png> <signature>
→ a/t_fond.jpg (tunnel + Cristiano, sans Gabriel), a/t_gab.png, a/b_fond.jpg (image remontée, bas prolongé, sans Gabriel), a/b_gab.png, a/signature.jpg"""
import sys,cv2,numpy as np
sys.path.insert(0,'../../tools');from calques_lib import plate
T,TM,B,BM,SG=sys.argv[1:6];J=[cv2.IMWRITE_JPEG_QUALITY,94]
big=lambda a,k=1:(lambda n,l,st,_:np.where(l==1+st[1:,4].argmax(),a,0).astype('uint8'))(*cv2.connectedComponentsWithStats((a>40).astype('uint8')))
# ---------- tunnel : Gabriel séparé de Cristiano (contour affiné par GrabCut dans une bande de ±16 px) ----------
im=cv2.resize(cv2.imread(T),(1080,1920),interpolation=cv2.INTER_LANCZOS4);a=cv2.imread(TM,-1)[...,3]
Z=[(0,0),(440,0),(435,380),(535,400),(590,480),(600,560),(575,622),(548,652),(400,728),(270,803),(213,880),(178,950),(150,1050),(103,1195),(86,1250),(90,1290),(60,1500),(-195,2200),(-195,0)]
pz=np.array([(130+x/1.5,250+y/1.5) for x,y in Z]);C=np.zeros((1920,1080),'uint8');cv2.fillPoly(C,[pz.round().astype(int)],255) # côté Cristiano
e=lambda m,r:cv2.erode(m,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*r+1,)*2));g=np.full(C.shape,cv2.GC_PR_FGD,'uint8');g[C>0]=cv2.GC_PR_BGD;g[e(C,13)>0]=cv2.GC_BGD;g[e(255-C,13)>0]=cv2.GC_FGD
y0,y1,x0,x1=480,1140,150,600;r=im[y0:y1,x0:x1].copy();gm=g[y0:y1,x0:x1].copy();cv2.grabCut(r,gm,None,np.zeros((1,65)),np.zeros((1,65)),6,cv2.GC_INIT_WITH_MASK)
q=((gm==1)|(gm==3)).astype('uint8')*255;q=cv2.medianBlur(q,9);G=255-C;G[y0:y1,x0:x1]=q;G=cv2.GaussianBlur(G,(5,5),0);G=np.clip((G.astype('f')-90)*255/120,0,255)
ga=np.minimum(a.astype('f'),G).astype('uint8');ga=big(ga);ga=np.clip((ga.astype('f')-25)*255/215,0,255).astype('uint8')
cv2.imwrite('a/t_fond.jpg',plate(im,ga,31),J);cv2.imwrite('a/t_gab.png',np.dstack([im,ga]))
# ---------- Ballon d'Or : image pleine largeur, remontée de 195 px pour que tout soit centré et que les sous-titres passent sous le menton ----------
UP=195;im=cv2.resize(cv2.imread(B),(1080,1920),interpolation=cv2.INTER_LANCZOS4);a=cv2.resize(cv2.imread(BM,-1)[...,3],(1080,1920))
k=1080/941;c=(474*k,446*k);d=np.zeros(a.shape,'uint8');cv2.circle(d,(round(c[0]),round(c[1])),round(143.5*k),255,-1,cv2.LINE_AA);a=np.maximum(a,cv2.GaussianBlur(d,(3,3),0)) # le ballon, que le détourage avait troué
s=np.zeros(a.shape,'uint8');cv2.fillPoly(s,[(np.array([(385,520),(590,520),(612,560),(610,660),(540,688),(440,688),(372,655),(368,590)])*k).astype(int)],255);a=np.maximum(a,cv2.GaussianBlur(s,(5,5),0));a=big(a);f=plate(im,a,31)
def bas(x,y0=1712,H=1980): # le bas (maillot uni sous FLY BETTER, public flou) étiré peu à peu, sans copie ni reflet
  n=H+UP-y0;u=np.linspace(0,1,n);m=1919-y0;p=m/n;v=y0+m*(u*(1-.0)+(1-1/p if p>1 else (1/p-1)*.55)*u*(1-u));my=np.concatenate([np.arange(y0),v]).astype('f')[UP:]
  return cv2.remap(x,np.tile(np.arange(1080,dtype='f'),(len(my),1)),np.tile(my[:,None],(1,1080)),cv2.INTER_CUBIC)
cv2.imwrite('a/b_fond.jpg',bas(f),J);cv2.imwrite('a/b_gab.png',bas(np.dstack([im,a])));print('ballon : centre',c[0],c[1]-UP,'rayon',143.5*k)
# ---------- signature ----------
im=cv2.imread(SG)[4:];cv2.imwrite('a/signature.jpg',im,J);print('signature',im.shape)
