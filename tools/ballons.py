#!/usr/bin/env python3
"""Ballons « aluminium » en forme de chiffre (ou d'étoile) : masque de la police → surface gonflée (équation de Poisson) + plis de couture → maillage pour three.js.
Usage : ballons.py <police.ttf|woff2> <sortie.js> 0 1 2 6 7 8 9 etoile      (police utilisée : M PLUS Rounded 1c Black, npm @fontsource/m-plus-rounded-1c)"""
import sys,json,base64,io,numpy as np
from PIL import Image,ImageDraw,ImageFont
from scipy import ndimage as nd,sparse as sp
from scipy.sparse.linalg import spsolve
from scipy.spatial import Delaunay,cKDTree
from skimage import measure
HAUT=420 # hauteur du chiffre en px de calcul
def police(f,t):
  if f.endswith('.woff2'):
    from fontTools.ttLib import TTFont
    b=io.BytesIO();x=TTFont(f);x.flavor=None;x.save(b);b.seek(0);return ImageFont.truetype(b,t)
  return ImageFont.truetype(f,t)
def masque(c,font):
  if c=='etoile':
    S=1400;im=Image.new('L',(S,S));d=ImageDraw.Draw(im);R=620;r=R*.50;P=[]
    for k in range(10):
      a=-np.pi/2+k*np.pi/5;q=R if k%2==0 else r;P.append((S/2+q*np.cos(a),S/2+q*np.sin(a)))
    d.polygon(P,fill=255);a=np.asarray(im).astype('f')/255
    a=(nd.gaussian_filter(a,26)>.5).astype('f')   # coins arrondis
  else:
    im=Image.new('L',(1600,1900));ImageDraw.Draw(im).text((200,100),c,font=police(font,1400),fill=255);a=np.asarray(im).astype('f')/255
    a=(nd.gaussian_filter(a,12)>.5).astype('f')
  ys,xs=np.where(a>.5);a=a[ys.min()-40:ys.max()+41,xs.min()-40:xs.max()+41]
  k=HAUT/(a.shape[0]-80);return nd.zoom(nd.gaussian_filter(a,.5/k),k,order=1)
def gonfle(a,seed):
  m=a>.5;H,W=m.shape;idx=-np.ones(m.shape,int);ys,xs=np.where(m);n=len(ys);idx[ys,xs]=np.arange(n)
  I=[];J=[];V=[]
  for dy,dx in ((0,1),(0,-1),(1,0),(-1,0)):
    q=idx[ys+dy,xs+dx];ok=q>=0;I+=[np.arange(n)[ok]];J+=[q[ok]];V+=[-np.ones(ok.sum())]
  A=sp.csr_matrix((np.concatenate(V+[np.full(n,4.)]),(np.concatenate(I+[np.arange(n)]),np.concatenate(J+[np.arange(n)]))),shape=(n,n))
  phi=np.zeros(m.shape);phi[ys,xs]=spsolve(A.tocsc(),np.ones(n))
  z=np.sqrt(2*phi)*.80
  # plis : bruit le long de la couture, qui s'éteint vers le centre
  rng=np.random.default_rng(seed);d=nd.distance_transform_edt(m);C=measure.find_contours(a,.5);pts=np.concatenate(C);arc=[];o=0
  for c in C:
    l=np.r_[0,np.cumsum(np.hypot(*np.diff(c,axis=0).T))];arc.append(l+o);o+=l[-1]+500
  arc=np.concatenate(arc);_,k=cKDTree(pts).query(np.c_[ys,xs]);s=arc[k];wr=np.zeros(n)
  for lam,am in ((46,.55),(27,.8),(17,.8),(11,.5)):
    f=2*np.pi/lam;env=.5+.5*np.sin(2*np.pi*s/(lam*5.3)+rng.uniform(0,6.28));wr+=am*env*np.sin(f*s+rng.uniform(0,6.28)+1.3*np.sin(s/61+rng.uniform(0,6)))
  w=max(z.max(),1);dd=d[ys,xs];fall=np.exp(-dd/(.30*w))
  zz=z.copy();zz[ys,xs]*=1+.17*wr*fall
  return m,nd.gaussian_filter(zz,.9)*m,d,C
def maille(c,font,seed):
  a=masque(c,font);m,z,d,C=gonfle(a,seed);H,W=a.shape
  gy,gx=np.gradient(z);ey,ex=np.gradient(nd.gaussian_filter(nd.distance_transform_edt(m)-nd.distance_transform_edt(~m),1.2));P=[]
  for c_ in C:
    l=np.r_[0,np.cumsum(np.hypot(*np.diff(c_,axis=0).T))];t=np.arange(0,l[-1],2.2);P.append(np.c_[np.interp(t,l,c_[:,0]),np.interp(t,l,c_[:,1])])
  B=np.concatenate(P);nb=len(B)
  g=np.stack([nd.map_coordinates(ey,B.T,order=1),nd.map_coordinates(ex,B.T,order=1)],1);g/=np.linalg.norm(g,axis=1)[:,None]+1e-9
  R=[B]+[B+g*q for q in (.8,2.,3.8,6.2)]
  yy,xx=np.mgrid[0:H:3.4,0:W:3.4];G=np.c_[yy.ravel(),xx.ravel()];dG=nd.map_coordinates(d,G.T,order=1);R.append(G[dG>8]);V=np.concatenate(R)
  dv=nd.map_coordinates(d,V.T,order=1);V=V[np.r_[np.ones(nb,bool),dv[nb:]>.25]]
  T=Delaunay(V);ce=V[T.simplices].mean(1);F=T.simplices[nd.map_coordinates(a,ce.T,order=1)>.5]
  Z=nd.map_coordinates(z,V.T,order=1);Z[:nb]=0
  N=np.c_[-nd.map_coordinates(gx,V.T,order=1),-nd.map_coordinates(gy,V.T,order=1),np.ones(len(V))]
  N[:nb]=np.c_[-g[:,1],-g[:,0],np.full(nb,.12)];N/=np.linalg.norm(N,axis=1)[:,None]
  X=np.c_[(V[:,1]-W/2)/HAUT,-(V[:,0]-H/2)/HAUT,Z/HAUT];N=np.c_[N[:,0],-N[:,1],N[:,2]]
  p=X[F];cr=np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])[:,2];F[cr<0]=F[cr<0][:,::-1]
  n=len(X);XX=np.r_[X,X*[1,1,-1]].astype('<f4');NN=np.r_[N,N*[1,1,-1]].astype('<f4');FF=np.r_[F,F[:,::-1]+n].astype('<u4')
  e=lambda q:base64.b64encode(q.tobytes()).decode()
  print(c,a.shape,len(XX),len(FF),'épaisseur',round(float(Z.max()/HAUT),3));return dict(p=e(XX),n=e(NN),i=e(FF),w=W/HAUT)
if __name__=='__main__':
  font,out=sys.argv[1:3];J={c:maille(c,font,11+k*7) for k,c in enumerate(sys.argv[3:])}
  open(out,'w').write('window.BALLONS='+json.dumps(J)+';')
