#!/usr/bin/env python3
"""Mur des vidéos d'Ivan : la facecam en direct recule et devient une tuile parmi ses vidéos de 2026, la caméra se promène, puis replonge dans la facecam.
Usage (dossier projet) : python3 src/mur.py mur.json [i,i,…]  → mur/%04d.jpg (numéro = image du montage)
mur.json = 24 tuiles [["video.mp4", début_s], …] (rangées de 5 de gauche à droite et de haut en bas, la tuile du centre est la facecam)."""
import sys,os,re,json,cv2,numpy as np
T0,T1=74.92,78.10
ORD=[(c,r) for r in range(5) for c in range(5) if (c,r)!=(2,2)];TU=[(c,r,v,d) for (c,r),(v,d) in zip(ORD,json.load(open(sys.argv[1])))]
W,H=1080,1920;tw,th=360,640;GX,GY=1.10,16/9+.10
cubic=lambda x:4*x**3 if x<.5 else 1-(-2*x+2)**3/2
cl=lambda x:min(1,max(0,x))
def kf(t,K,e=cubic):
  if t<=K[0][0]:return np.array(K[0][1],float)
  for (a,x),(b,y) in zip(K,K[1:]):
    if t<b:return np.array(x,float)+(np.array(y,float)-np.array(x,float))*e((t-a)/(b-a))
  return np.array(K[-1][1],float)
def cam(t):
  """x,y (centre visé, en tuiles), recul (1 = la tuile remplit l'écran), lacet, tangage, roulis (degrés)"""
  return kf(t,[(T0,[0,0,1,0,0,0]),(75.72,[-.25,-.35,3.25,-16,9,-7]),(77.28,[.45,.28,3.05,13,-6,5]),(78.06,[0,0,1,0,0,0])])
def proj(pts,t):
  x,y,d,ya,pi,ro=cam(t);ya,pi,ro=[np.radians(v) for v in (ya,pi,ro)];p=np.array(pts,float)-[x,y];p=np.c_[p,np.zeros(len(p))]
  Ry=np.array([[np.cos(ya),0,np.sin(ya)],[0,1,0],[-np.sin(ya),0,np.cos(ya)]]);Rx=np.array([[1,0,0],[0,np.cos(pi),-np.sin(pi)],[0,np.sin(pi),np.cos(pi)]]);Rz=np.array([[np.cos(ro),-np.sin(ro),0],[np.sin(ro),np.cos(ro),0],[0,0,1]])
  q=p@(Rz@Rx@Ry).T;foc=2.4;z=q[:,2]+d*foc;return np.c_[W/2+q[:,0]*W*foc/z,H/2+q[:,1]*W*foc/z]
mr=np.zeros((th,tw),'uint8');r=26;cv2.rectangle(mr,(r,0),(tw-r,th),255,-1);cv2.rectangle(mr,(0,r),(tw,th-r),255,-1)
for c in ((r,r),(tw-r-1,r),(r,th-r-1),(tw-r-1,th-r-1)):cv2.circle(mr,c,r,255,-1,cv2.LINE_AA)
sh=np.zeros((th+160,tw+160),'float32');sh[80:-80,80:-80]=mr/255.;sh=cv2.GaussianBlur(sh,(0,0),22)
fond=np.zeros((H,W,3),'float32');yy,xx=np.mgrid[0:H,0:W];g=1-.16*(((xx-540)/900)**2+((yy-800)/1500)**2);fond[:]=np.array([208,200,206]);fond*=g[...,None]
m=open('mentontrack.js').read();S=json.loads(re.search(r'CHINSC=(\[.*?\])',m).group(1));C=json.load(open('cuts.json'));CH=json.loads(re.search(r'CHIN=(\[.*?\])',m).group(1));TR=json.loads(re.search(r'TRACK\s*=\s*(\[.*?\]\])',open('facetrack.js').read()).group(1))
def direct(i): # même cadrage que camera() de projects/_commun/facecam.js
  k=max(j for j,c in enumerate(C[:-1]) if i/30>=c-1e-6);f=TR[i];sc=max(1.06,S[k],540/f[0]+.004,540/(1080-f[0])+.004);ty=min(0,max(1030-CH[i]*sc,1920-1920*sc));tx=540-f[0]*sc
  return cv2.warpAffine(cv2.imread(f'fr/{i+1:04d}.jpg'),np.array([[sc,0,tx],[0,sc,ty]]),(W,H),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
I=[int(x) for x in sys.argv[2].split(',')] if len(sys.argv)>2 else list(range(round(T0*30),round(T1*30)))
os.makedirs('mur',exist_ok=True);CAP=[]
for c,r_,v,d in TU:
  q=cv2.VideoCapture(v);assert q.isOpened(),v;CAP.append([q,-1,None,d,q.get(5) or 30])
def tuile(k,i):
  q=CAP[k];n=round((q[3]+(i-round(T0*30))/30)*q[4])
  if q[1]<0 or n-q[1]>40 or n<q[1]:q[0].set(cv2.CAP_PROP_POS_FRAMES,n);q[1]=n-1
  while q[1]<n:
    if not q[0].grab():break
    q[1]+=1;ok,im=q[0].retrieve();q[2]=cv2.resize(im,(tw,th),interpolation=cv2.INTER_AREA)
  return q[2]
for i in I:
  t=i/30;im=[tuile(k,i) for k in range(len(TU))];liv=direct(i);acc=np.zeros((H,W,3),'float32');sp=np.abs(proj([[1.5,1.5]],t+.02)-proj([[1.5,1.5]],t-.02)).max();n=1 if sp<6 else 5 if sp<40 else 9
  for s in range(n):
    u=t+((s/(n-1)-.5)/62 if n>1 else 0);z=fond.copy();sm=np.zeros((H//4,W//4),'float32')
    def quad(c,r_,m0=0):
      x,y=(c-2)*GX,(r_-2)*GY;a,b=.5+m0/tw,8/9+m0/tw;return proj([[x-a,y-b],[x+a,y-b],[x+a,y+b],[x-a,y+b]],u).astype('float32')
    L=[(c,r_,im[k],mr) for k,(c,r_,_,_) in enumerate(TU)]
    for c,r_,_,_ in L+[(2,2,0,0)]:
      q=(quad(c,r_,80)+[10,26])/4
      if (q.max(0)<0).any() or q[:,0].min()>W/4 or q[:,1].min()>H/4:continue
      Mx=cv2.getPerspectiveTransform(np.float32([[0,0],[tw+160,0],[tw+160,th+160],[0,th+160]]),q.astype('float32'));sm=np.maximum(sm,cv2.warpPerspective(sh,Mx,(W//4,H//4)))
    z*=1-.42*cv2.resize(sm,(W,H))[...,None]
    rl=cl((cam(u)[2]-1)/.25);ml=cv2.resize(mr,(W,H));ml=(255-(255-ml.astype('float32'))*rl).astype('uint8')   # coins arrondis seulement quand la facecam est devenue une tuile
    for c,r_,x,mm in L+[(2,2,liv,ml)]:
      q=quad(c,r_)
      if (q.max(0)<0).any() or q[:,0].min()>W or q[:,1].min()>H:continue
      h,w=x.shape[:2];x0,y0=np.maximum(0,np.floor(q.min(0))-1).astype(int);x1,y1=min(W,int(q[:,0].max())+2),min(H,int(q[:,1].max())+2)
      if x1<=x0 or y1<=y0:continue
      Mx=cv2.getPerspectiveTransform(np.float32([[0,0],[w,0],[w,h],[0,h]]),(q-[x0,y0]).astype('float32'))
      e=max(1,w/max(1,np.hypot(*(q[1]-q[0]))));sr=cv2.GaussianBlur(x,(0,0),.42*e) if e>1.5 else x
      o=cv2.warpPerspective(sr,Mx,(x1-x0,y1-y0),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE);a=cv2.warpPerspective(mm,Mx,(x1-x0,y1-y0),flags=cv2.INTER_LINEAR)[...,None]/255.
      if rl==0 and (c,r_)==(2,2) and cam(u)[2]<=1.0001:a[:]=1
      z[y0:y1,x0:x1]=z[y0:y1,x0:x1]*(1-a)+o*a
    acc+=z/n
  cv2.imwrite(f'mur/{i:04d}.jpg',acc.clip(0,255).astype('uint8'),[1,93])
print('OK',len(I))
