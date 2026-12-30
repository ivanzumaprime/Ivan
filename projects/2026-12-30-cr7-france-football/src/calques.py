"""Calques des deux images d'Ivan : bureau de Cristiano (trophée + papiers au premier plan) et Mbappé (cercle doré + joueur). Aucun personnage en double : il est retiré du fond."""
import numpy as np,cv2
W,H=1080,1919
rd=lambda p:cv2.resize(cv2.imread(p),(W,H),interpolation=cv2.INTER_LANCZOS4)
k=W/941
def poly(pts,b=3):
  m=np.zeros((H,W),'uint8');cv2.fillPoly(m,[(np.array(pts)*k).astype(np.int32)],255,cv2.LINE_AA);return cv2.GaussianBlur(m,(b,b),0)
def plate(im,m,d,s=.5):
  z=(W//2,H//2);D=cv2.dilate((m>12).astype('uint8'),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(d,d)))
  v=cv2.inpaint(cv2.resize(im,z,interpolation=cv2.INTER_AREA),(cv2.resize(D*255,z)>0).astype('uint8'),7,cv2.INPAINT_TELEA);v=cv2.resize(v,(W,H),interpolation=cv2.INTER_CUBIC)
  q=cv2.GaussianBlur((D*255).astype('float32'),(5,5),0)[...,None]/255;return (im*(1-q)+v*q).clip(0,255).astype('uint8')
def pad(x):return np.vstack([x,x[-1:]])
# --- Cristiano
im=rd('a/cr7.png');m=np.zeros((H,W),'uint8');cv2.circle(m,(round(816*k),round(807*k)),round(111*k),255,-1,cv2.LINE_AA)
m=np.maximum(m,poly([(770,905),(862,905),(905,925),(924,950),(924,1004),(941,1006),(941,1157),(782,1157),(672,1130),(676,1056),(706,1048),(706,1008),(728,1000),(732,948),(750,925)]))
cv2.imwrite('a/c_troph.png',pad(np.dstack([im,m])));cv2.imwrite('a/c_fond.jpg',pad(plate(im,m,25)),[1,95])
# --- Mbappé
im=rd('a/mbappe.png');a=cv2.resize(cv2.imread('/tmp/mt_mbappe_isn.png',-1)[...,3],(W,H))
yy,xx=np.mgrid[:H,:W];body=poly([(300,90),(420,85),(560,110),(600,260),(580,370),(700,420),(790,470),(830,640),(875,850),(860,980),(790,1050),(790,1330),(750,1340),(745,1672),(205,1672),(200,1340),(180,1320),(210,1060),(80,930),(80,830),(120,700),(165,480),(300,420),(370,370),(320,300)],5)
a=(a.astype(int)*body//255).astype('uint8');a=np.where(a>150,255,a)
fill=poly([(400,400),(540,400),(740,500),(800,850),(700,1000),(720,1300),(700,1672),(240,1672),(220,1300),(250,1000),(150,870),(200,520)]);a=np.maximum(a,np.where((fill>0)&(cv2.erode(cv2.morphologyEx((a>60).astype('uint8'),cv2.MORPH_CLOSE,np.ones((25,25))),np.ones((5,5)))>0),255,0).astype('uint8'))
a=cv2.GaussianBlur(cv2.erode(a,np.ones((3,3))),(3,3),0);cv2.imwrite('a/m_joueur.png',pad(np.dstack([im,a])))
bg=plate(im,a,31);cv2.imwrite('a/m_fond.jpg',pad(bg),[1,95])
r=np.hypot(xx-457*k,yy-478*k);ring=((r>400*k)&(r<485*k)&(yy<800*k)).astype('uint8')*255
s=8;sm=cv2.resize(bg,(W//s,H//s),interpolation=cv2.INTER_AREA);v=cv2.inpaint(sm,(cv2.resize(ring,(W//s,H//s))>10).astype('uint8'),9,cv2.INPAINT_TELEA);v=cv2.resize(cv2.GaussianBlur(v,(7,7),0),(W,H),interpolation=cv2.INTER_CUBIC)
q=cv2.GaussianBlur(ring.astype('float32'),(31,31),0)[...,None]/255;cv2.imwrite('a/m_fond0.jpg',pad((bg*(1-q)+v*q).clip(0,255).astype('uint8')),[1,95])
L=[]
for p in ['c_fond.jpg','c_troph.png','m_fond.jpg','m_fond0.jpg','m_joueur.png']:
  d=cv2.imread('a/'+p,-1)
  if d.shape[2]==4:o=d[...,3:]/255;d=(d[...,:3]*o+np.array([255,0,255])*(1-o)).astype('uint8')
  L.append(cv2.resize(d,(500,889)))
cv2.imwrite('/tmp/l.jpg',np.hstack(L))
