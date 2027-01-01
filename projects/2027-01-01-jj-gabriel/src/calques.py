#!/usr/bin/env python3
"""Calques des trois images d'Ivan. Usage (dossier projet) : calques.py <tunnel CR7+Gabriel> <détourage RVM tunnel.png> <Ballon d'Or> <détourage RVM ballon.png> <signature>
→ a/t_fond.jpg (tunnel + Cristiano, sans Gabriel), a/t_gab.png, a/b_fond.jpg (décor prolongé en haut et sur les côtés, sans Gabriel), a/b_gab.png, a/signature.jpg"""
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
# ---------- Ballon d'Or : image à 0,92, descendue pour que les sous-titres passent entre le trophée et le visage ; haut et côtés prolongés ----------
K=.92;W2=round(1080*K);im=cv2.imread(B);H2=round(im.shape[0]*W2/im.shape[1]);im=cv2.resize(im,(W2,H2),interpolation=cv2.INTER_AREA if W2<im.shape[1] else cv2.INTER_LANCZOS4);a=cv2.resize(cv2.imread(BM,-1)[...,3],(W2,H2))
k=W2/941;c=(474*k,446*k);d=np.zeros(a.shape,'uint8');cv2.circle(d,(round(c[0]),round(c[1])),round(143.5*k),255,-1,cv2.LINE_AA);a=np.maximum(a,cv2.GaussianBlur(d,(3,3),0)) # le ballon, que le détourage avait troué
s=np.zeros(a.shape,'uint8');cv2.fillPoly(s,[(np.array([(385,520),(590,520),(612,560),(610,660),(540,688),(440,688),(372,655),(368,590)])*k).astype(int)],255);a=np.maximum(a,cv2.GaussianBlur(s,(5,5),0));a=big(a)
TOP=363;L=(1080-W2)//2;R=1080-W2-L;f=plate(im,a,31).astype('f')
# confettis du haut retirés (ouverture), pour étirer seulement la lumière du décor (au-dessus de l'arche dorée) ; puis quelques vrais confettis reposés ailleurs
h=185;z=cv2.morphologyEx(np.pad(f[:h+60],((60,0),(0,0),(0,0)),mode='edge').astype('uint8'),cv2.MORPH_OPEN,np.ones((45,45)))[60:60+h];z=cv2.GaussianBlur(z,(0,0),12).astype('f')
yy=np.linspace(0,1,h+TOP);src=(h-1)*(yy**1.6);haut=cv2.remap(z,np.tile(np.arange(W2,dtype='f'),(h+TOP,1)),np.tile(src.astype('f')[:,None],(1,W2)),cv2.INTER_LINEAR)
m=np.linspace(0,1,h)[:,None,None];m=m*m*(3-2*m);o=np.concatenate([haut[:TOP],haut[TOP:]*(1-m)+f[:h]*m,f[h:]],0)
t=cv2.morphologyEx(f[:TOP].astype('uint8'),cv2.MORPH_TOPHAT,np.ones((45,45))).max(2).astype('f');t[:,:200]=0;t[:,-60:]=0;t=np.clip((t-22)/45,0,1);t=cv2.GaussianBlur(t,(3,3),0)[...,None]
t=np.roll(t,-330,1);o[:TOP]=o[:TOP]*(1-t)+np.roll(f[:TOP],-330,1)*t
def cote(x,n,w=120): # bord étiré de quelques pixels (fond flou de la photo), sans copie ni reflet
  e0=cv2.resize(x[:,:w],(w+n[0],x.shape[0]),interpolation=cv2.INTER_CUBIC);e1=cv2.resize(x[:,-w:],(w+n[1],x.shape[0]),interpolation=cv2.INTER_CUBIC);return np.concatenate([e0,x[:,w:-w],e1],1)
o=cote(o,(L,R));o=o+np.random.default_rng(2).normal(0,1.6,o.shape[:2])[...,None];cv2.imwrite('a/b_fond.jpg',o[:1960].clip(0,255).astype('uint8'),J)
S=np.zeros((TOP+H2,1080,4),'uint8');S[TOP:,L:L+W2]=np.dstack([im,a]);cv2.imwrite('a/b_gab.png',S[:2060]);print('ballon : centre',L+c[0],TOP+c[1],'rayon',143.5*k)
# ---------- signature ----------
im=cv2.imread(SG)[4:];cv2.imwrite('a/signature.jpg',im,J);print('signature',im.shape)
