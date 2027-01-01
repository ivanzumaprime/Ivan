#!/usr/bin/env python3
"""Calques des trois prédictions (affiches déjà fournies par Ivan pour d'autres vidéos) : Real (bureau Mourinho–Pérez), Cristiano (tête), OM (Genesio).
Personnages détourés (a/m_*.png, RVM), retirés du décor, décor net prolongé. Usage (dossier projet) : python3 src/affiches.py → a/r_*, a/c_*, a/o_*"""
import sys,cv2,numpy as np
sys.path.insert(0,'../../tools')
from calques_lib import plate,ext,save,W,H
def lire(p):return cv2.resize(cv2.imread(p)[:,:,:3],(W,H),interpolation=cv2.INTER_AREA)
def perso(im,m):
  q=cv2.resize(cv2.imread(m,-1),(W,H));a=q[...,3];k=np.clip((a.astype('f')/255-.90)/.09,0,1)[...,None];return (im*k+q[...,:3]*(1-k)).astype('uint8'),a
# Real : rien à déplacer, les sous-titres passent sur les vestes
im=lire('../2026-12-07-perez-mourinho/a/perez_mourinho_bureau.png');g,a=perso(im,'a/m_bureau.png');a[1330:]=0;save('a/r_gens.png',g,a);save('a/r_fond.jpg',plate(im,a,21))
# Cristiano : ballon à part (le bord droit, hors cadre sur la photo, est complété avec sa propre texture tournée de 180°), décor prolongé de 236 px en haut (« HUMAIN » passe sous les sous-titres)
im=lire('../2026-12-08-rush0474/a/cr7_tete.png');g,a=perso(im,'a/m_cr7.png');D=236;cx,cy,r=926,333,207;R=r+8;yy,xx=np.mgrid[0:H,0:W].astype('f')
pad=cv2.copyMakeBorder(im,0,0,0,80,cv2.BORDER_REPLICATE);q=pad[cy-R:cy+R+1,cx-R:cx+R+1].astype('f');u=cv2.rotate(q,cv2.ROTATE_180);X,Y=np.meshgrid(np.arange(2*R+1)-R,np.arange(2*R+1)-R);k=np.clip((X-(W-cx-16))/12,0,1)[...,None].astype('f')
li=lambda v,m:(v*m).sum((0,1))/m.sum();anneau=((X>W-cx-34)&(X<W-cx-14)&(np.hypot(X,Y)<r-6)).astype('f')[...,None];u=(u*(li(q,anneau)/np.maximum(1,li(u,anneau)))).clip(0,255);bal=q*(1-k)+u*k
fa=np.clip((a[cy-R:cy+R+1,cx-R:min(W,cx+R+1)].astype('f')),0,255);fa=np.pad(fa,((0,0),(0,2*R+1-fa.shape[1])));al=np.clip((r-1-np.hypot(X,Y))/2+.5,0,1)*255;save('a/c_ballon.png',bal,al);print('ballon',(cx-R,cy-R+D),bal.shape)
# décor sans ballon ni joueur : public recollé à la place du ballon (raccord de Poisson), barre du but prolongée ligne par ligne derrière lui
P=cv2.copyMakeBorder(im,0,0,0,160,cv2.BORDER_REFLECT_101);x0,x1,y0,y1=cx-r-26,cx+r+26,cy-r-26,cy+r+26;pc=cv2.resize(im[0:470,0:300],(x1-x0,y1-y0),interpolation=cv2.INTER_CUBIC);mk=np.zeros((y1-y0,x1-x0),'uint8');cv2.circle(mk,(cx-x0,cy-y0),r+14,255,-1);P=cv2.seamlessClone(pc,P,mk,(int((x0+x1)/2),int((y0+y1)/2)),cv2.NORMAL_CLONE);im2=P[:,:W]
T=(cv2.dilate((a>12).astype('uint8'),np.ones((27,27)))>0);pl=plate(im2,a,31).astype('f')
for y in range(560,1000):
  m=np.where(T[y])[0]
  if len(m)<4:continue
  i,j=m[0],m[-1];c0=im2[y,max(0,i-14):max(1,i-2)].mean(0) if i>6 else im2[y,min(W-1,j+2):min(W,j+14)].mean(0);c1=im2[y,min(W-1,j+2):min(W,j+14)].mean(0) if j<W-6 else c0;w=np.linspace(0,1,j-i+1)[:,None];v=c0*(1-w)+c1*w;kk=min(1,min(y-560,1000-y)/30);pl[y,i:j+1]=pl[y,i:j+1]*(1-kk)+v*kk
save('a/c_fond.jpg',ext(pl.clip(0,255).astype('uint8')[:H-D],D,'copy'))
z=np.zeros_like(g);za=np.zeros_like(a);z[D:]=g[:H-D];za[D:]=a[:H-D];save('a/c_cr7.png',z,za)
# OM : l'affiche telle quelle
im=lire('../2026-12-07-om-prime/a/genesio.png');g,a=perso(im,'a/m_genesio.png');save('a/o_gen.png',g,a);save('a/o_fond.jpg',plate(im,a,23))
T=[]
for n in ('r_fond.jpg','r_gens.png','c_fond.jpg','c_cr7.png','c_ballon.png','o_fond.jpg','o_gen.png'):
  q=cv2.imread('a/'+n,-1)
  if q.shape[2]==4:k=q[...,3:]/255.;q=(q[...,:3]*k+np.array([200,60,200])*(1-k)).astype('uint8')
  s=640/max(q.shape[0],1920);q=cv2.resize(q,None,fx=s,fy=s,interpolation=cv2.INTER_AREA);c=np.full((640,360,3),30,'uint8');c[:q.shape[0],:q.shape[1]]=q;T.append(c)
cv2.imwrite('a/affiches_controle.jpg',np.hstack(T),[1,90])
