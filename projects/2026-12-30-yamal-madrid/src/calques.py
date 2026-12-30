"""Calques des deux images d'Ivan : affiche Yamal (décor / joueur / HERE / WE / GO) et Barça (fond / 5 cartes de score). Rien en double : chaque élément animé est retiré du fond."""
import sys;sys.path.insert(0,"../../tools");import calques_lib as L_
import numpy as np,cv2
K=1.25;W=1080
def poly(sh,pts,b=3):
  m=np.zeros(sh[:2],'uint8');cv2.fillPoly(m,[(np.array(pts)*K).astype(np.int32)],255,cv2.LINE_AA);return cv2.GaussianBlur(m,(b,b),0) if b else m
def plate(im,m,d,s=.5):
  h,w=im.shape[:2];z=(int(w*s),int(h*s));D=cv2.dilate((m>12).astype('uint8'),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(d,d)))
  v=cv2.inpaint(cv2.resize(im,z,interpolation=cv2.INTER_AREA),(cv2.resize(D*255,z)>0).astype('uint8'),7,cv2.INPAINT_TELEA);v=cv2.resize(v,(w,h),interpolation=cv2.INTER_CUBIC)
  q=cv2.GaussianBlur((D*255).astype('float32'),(5,5),0)[...,None]/255;return (im*(1-q)+v*q).clip(0,255).astype('uint8')
def full(x,fade): # fondu au noir vers le bas puis noir, jusqu'à 1920
  h=x.shape[0];f=np.interp(np.arange(h),fade,[1,0])[:,None,None];return np.vstack([x*f,np.zeros((1920-h,W,3))]).clip(0,255).astype('uint8')
def up(p):
  x=cv2.imread(p);return cv2.resize(x,(W,round(x.shape[0]*W/x.shape[1])),interpolation=cv2.INTER_LANCZOS4)
mul=lambda a,b:(a.astype('uint16')*b//255).astype('uint8')
# --- affiche Yamal
im=up('a/yamal.jpg')[:-8];im=im[4:];h=im.shape[0]  # liseré du haut retiré
a=cv2.resize(cv2.imread('/tmp/mt_yamal.png',-1)[...,3],(W,h+12))[4:4+h]
hsv=cv2.cvtColor(im,cv2.COLOR_BGR2HSV);txt=np.zeros((h,W),'uint8');y0,y1=int(938*K)-4,int(1086*K)-4
z=poly(im.shape,[(92,938),(396,938),(376,1086),(68,1086)],0)|poly(im.shape,[(408,938),(796,938),(796,970),(778,1086),(408,1086)],0)
lum=im.max(2).astype(int);bgl=np.interp(np.arange(h),[y0,y1],[150,55])[:,None]
t=np.clip((lum-np.maximum(bgl,0)-25)*4,0,255).astype('uint8');t=mul(t,z)
n,l,st,_=cv2.connectedComponentsWithStats((t>90).astype('uint8'));keep=np.zeros_like(t)
for i in range(1,n):
  if st[i,4]>2500:keep[l==i]=1
t=mul(t,cv2.dilate(keep,np.ones((3,3)))*255)
sl=lambda x:[(x+16,938),(1000,938),(1000,1086),(x-10,1086)]
R=[poly(im.shape,sl(x),0) for x in (0,398,627)];parts=[mul(t,255-R[1]),mul(mul(t,R[1]),255-R[2]),mul(t,R[2])]
yy=im.copy()
cv2.imwrite('/tmp/t.png',t)
for n_,p in zip(('here','we','go'),parts):cv2.imwrite(f'a/t_{n_}.png',np.dstack([im,p])[y0-10:y1+10])
base=plate(im,cv2.dilate(z,np.ones((9,9))),9,.25)
pl=poly(im.shape,[(270,90),(300,35),(400,4),(500,20),(556,90),(556,185),(543,262),(505,284),(590,283),(622,340),(720,400),(800,470),(864,520),(864,702),(760,637),(712,612),(662,560),(642,640),(640,900),(652,1149),(216,1149),(218,900),(236,742),(165,870),(115,920),(62,872),(62,790),(98,757),(68,755),(72,715),(103,555),(150,448),(300,373),(334,350),(338,318),(318,272),(296,232),(296,185),(272,150)],5)
A=mul(a,pl);body=poly(im.shape,[(330,390),(480,330),(610,420),(700,480),(640,600),(625,900),(625,940),(240,940),(250,700),(130,740),(130,560),(200,450)],5);A=np.maximum(A,mul(body,pl));A=np.where(A>170,255,A).astype('uint8');A=cv2.GaussianBlur(cv2.erode(A,np.ones((3,3))),(3,3),0)
T=(1920-h)//2
N=np.array([34,26,20],'float32');k=np.interp(np.arange(h),[int(850*K),int(1040*K)],[1,0])[:,None,None]
bg=plate(base,A,13).astype('float32')*k+N*(1-k)
r=bg[14:22].copy();x0,x1=int(385*K),int(498*K);r[:,x0:x1]=np.linspace(0,1,x1-x0)[None,:,None]*(r[:,x1:x1+1]-r[:,x0-1:x0])+r[:,x0-1:x0]  # la pointe de la couronne n'est pas étirée
r=cv2.GaussianBlur(r.mean(0)[None],(141,1),0);q=np.interp(np.arange(h),[2,90],[1,0])[:,None,None];lis=np.repeat(r,h,0)
mx=np.ones((h,W,1),'float32');mx[:,x0-10:x1+10]=np.interp(np.arange(h),[0,8],[1,0])[:,None,None]
bg=bg*(1-q*mx)+lis*q*mx
O=np.vstack([np.repeat(r,T,0)*np.linspace(.62,1,T)[:,None,None],bg,np.repeat(N[None,None],1920-T-h,0).repeat(W,1)*np.linspace(1,.55,1920-T-h)[:,None,None]])
L_.save('a/y_fond.jpg',O);af=np.interp(np.arange(h),(int(860*K),int(1000*K)),[1,0])[:,None]
L_.save('a/y_joueur.png',np.vstack([np.zeros((T,W,3)),base,np.zeros((1920-T-h,W,3))]),np.vstack([np.zeros((T,W)),A*af,np.zeros((1920-T-h,W))]));print('haut',T)
# --- Barça : cinq cartes
im=up('a/barca5.jpg')[:-12];im=im[int(18*K):];h=im.shape[0];o=18
Y=[(405,494),(500,589),(594,683),(688,777),(782,871)];M=np.zeros((h,W),'uint8')
for i,(p,q) in enumerate(Y):
  m=np.zeros((h,W),'uint8');x0,x1,v0,v1,r=[int(v*K) for v in (581,850.5,p-o,q-o,10)]
  cv2.rectangle(m,(x0+r,v0),(x1-r,v1),255,-1);cv2.rectangle(m,(x0,v0+r),(x1,v1-r),255,-1)
  for cx in (x0+r,x1-r):
    for cy in (v0+r,v1-r):cv2.circle(m,(cx,cy),r,255,-1,cv2.LINE_AA)
  m=cv2.GaussianBlur(m,(3,3),0);cv2.imwrite(f'a/s{i}.png',np.dstack([im,m])[v0-4:v1+5,x0-4:x1+5]);M=np.maximum(M,m);print(i,x0-4,v0-4,x1-x0+9,v1-v0+9)
T=(1920-h)//2;b=im.astype('float32');X0=int(566*K);S=im[int(930*K)-o:int(1150*K)-o,X0:].astype('float32')  # tribune nette de la même image, sous les cartes
sh=S.shape[0];src=im[int(930*K)-o:int(1150*K)-o,int(645*K):].astype('float32');src=np.concatenate([src[:,::1],src],1)[:,:W-X0]
F=np.zeros((h,W-X0,3),'float32');w8=np.zeros((h,1,1),'float32')
for k,y in enumerate(range(int(385*K),int(880*K),int(sh*.8))):
  t=np.roll(src,k*97,1);win=np.minimum(np.linspace(0,5,sh),np.linspace(5,0,sh)).clip(.02,1)[:,None,None];e=min(h,y+sh);F[y:e]+=(t*win)[:e-y];w8[y:e]+=win[:e-y]
F=F/np.maximum(w8,.02);F*=np.interp(np.arange(h),[int(385*K),int(520*K),int(870*K)],[.45,.8,.95])[:,None,None]
q=cv2.GaussianBlur(cv2.dilate(M,np.ones((19,19))).astype('float32'),(15,15),0)[...,None]/255;b[:,X0:]=b[:,X0:]*(1-q[:,X0:])+F*q[:,X0:]
b=b.clip(0,255).astype('uint8');J=cv2.resize(cv2.imread('/tmp/mt_barca5.png',-1)[...,3],(W,round(1171*W/864)))[int(18*K):int(18*K)+h];J[:,int(640*K):]=0;J=L_.solid(J);J[-24:,int(462*K):]=0
if J.shape[0]<h:J=np.vstack([J,J[-1:].repeat(h-J.shape[0],0)])
f0=L_.ext(L_.plate(b,J),T,'row','copy',dark=(1,.25),dtop=(1,.8));jo=L_.ext(b,T,dark=(1,.4));ja=L_.ext(J,T)[...,None]/255.
L_.save('a/b_fond.jpg',f0*(1-ja)+jo*ja);print('haut barça',T)
L=[]
for p in ['y_fond.jpg','y_joueur.png','b_fond.jpg']:
  d=cv2.imread('a/'+p,-1)
  if d.shape[2]==4:k=d[...,3:]/255;d=(d[...,:3]*k+np.array([255,0,255])*(1-k)).astype('uint8')
  L.append(cv2.resize(d,(500,889)))
c=np.zeros((889,500,3),'uint8');y=20
for p in ['t_here','t_we','t_go','s0','s4']:
  d=cv2.imread(f'a/{p}.png',-1);k=d[...,3:]/255;d=(d[...,:3]*k+np.array([255,0,255])*(1-k)).astype('uint8');s=min(1,480/d.shape[1]);d=cv2.resize(d,None,fx=s,fy=s);c[y:y+d.shape[0],10:10+d.shape[1]]=d;y+=d.shape[0]+12
cv2.imwrite('/tmp/l.jpg',np.hstack(L+[c]));print('texte',y0-10,y1+10)
