#!/usr/bin/env python3
"""Mur des affiches 2026 d'Ivan : la facecam en direct recule et devient une tuile parmi les images de ses vidéos, la caméra se promène, puis replonge dans la facecam (vrai flou de mouvement).
Usage (dossier projet) : python3 src/mur.py [part n | i,i,…]  → mur/%04d.jpg (numéro = image du montage)"""
import sys,os,re,json,cv2,numpy as np
T0,T1=74.70,77.90
# 24 affiches (rangées de 5, la facecam au centre) ; une affiche déjà montrée dans la vidéo n'est pas reprise. À gauche et à droite de la facecam : des affiches sans texte, pour ne pas coller un score aux sous-titres. « fond » : images détourées posées sur une couleur.
P='../';F=[['2026-12-08-rush0471/a/villa15.png'],['2026-12-07-barca-liga/a/split_yamal_tchouameni.png'],['2026-12-07-om-prime/a/classement.png'],['2026-12-08-rush0473/a/lfc.png','#c8102e','#7d0a1d'],['2026-12-08-rush0471/a/score32.png'],
['2026-12-08-rush0471/a/cinq6.png'],['2026-12-08-rush0474/a/escalier_76.png'],['2026-12-06-manu-coventry/img/score_crop.png'],['2026-12-07-om-prime/a/om_nice_hojbjerg.png'],['2026-12-08-rush0471/a/emery3.png'],
['2026-12-07-perez-mourinho/a/perez.jpg'],['2026-12-07-barca-liga/a/yamal_trophee.png'],['2026-12-08-rush0474/a/mbappe_detoure.png','#5b3fd6','#1d1457'],['2026-12-07-perez-mourinho/a/vini_mbappe.jpg'],
['2026-12-08-rush0471/a/villa_psg.png'],['2026-12-08-rush0472/a/barca_city_03.png'],['2026-12-08-rush0474/a/cr7_detoure.png','#1763c9','#0a1f52'],['2026-12-08-rush0473/a/liverpool_barca_40.png'],['2026-12-08-rush0471/a/emery_enrique.png'],
['2026-12-08-rush0473/a/real.png','#f4f4f8','#b9c2d6'],['2026-12-07-perez-mourinho/a/mourinho_ancelotti.png'],['2026-12-08-rush0472/a/raphinha_sol.png'],['2026-12-01-regle-hors-jeu/a/headD.png','#24b39b','#0c5a56'],['labo']]
F=[x for x in F if x[0]!='labo'];ORD=[(c,r) for r in range(5) for c in range(5) if (c,r)!=(2,2)];TU=[(c,r,x,0) for (c,r),x in zip(ORD,F+[F[0]])]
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
  return kf(t,[(T0,[0,0,1,0,0,0]),(75.48,[-.25,-.35,3.25,-16,9,-7]),(77.08,[.45,.28,3.05,13,-6,5]),(77.87,[0,0,1,0,0,0])])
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
I=list(range(round(T0*30),round(T1*30)));I=I[int(sys.argv[1])::int(sys.argv[2])] if len(sys.argv)>2 else [int(x) for x in sys.argv[1].split(',')] if len(sys.argv)>1 else I
os.makedirs('mur',exist_ok=True);hx=lambda h:np.array([int(h[k:k+2],16) for k in (5,3,1)],'float32')
def affiche(x): # couverture 9:16 centrée ; image détourée : posée entière sur un dégradé
  q=cv2.imread(P+x[0],-1);h,w=q.shape[:2]
  if len(x)==1:
    s=max(tw/w,th/h);q=cv2.resize(q[...,:3],(round(w*s),round(h*s)),interpolation=cv2.INTER_AREA);X=(q.shape[1]-tw)//2;Y=(q.shape[0]-th)//2;return q[Y:Y+th,X:X+tw]
  y=np.linspace(0,1,th)[:,None,None];o=np.repeat(hx(x[1])*(1-y)+hx(x[2])*y,tw,1);bas='detoure' in x[0];s=min(tw*(1.05 if bas else .74)/w,th*(.94 if bas else .74)/h);q=cv2.resize(q,(round(w*s),round(h*s)),interpolation=cv2.INTER_AREA).astype('float32');h,w=q.shape[:2];X0=(tw-w)//2;Y=th-h if bas else (th-h)//2;a=max(0,-X0);q=q[:,a:a+tw];X0=max(0,X0);k=q[...,3:]/255;o[Y:Y+h,X0:X0+q.shape[1]]=o[Y:Y+h,X0:X0+q.shape[1]]*(1-k)+q[...,:3]*k;return o.clip(0,255).astype('uint8')
IMG=[affiche(x) for _,_,x,_ in TU]
for i in I:
  t=i/30;im=IMG;liv=direct(i);acc=np.zeros((H,W,3),'float32');sp=np.abs(proj([[1.5,1.5]],t+.02)-proj([[1.5,1.5]],t-.02)).max();n=1 if sp<6 else 5 if sp<40 else 9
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
