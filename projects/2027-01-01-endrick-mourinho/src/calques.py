#!/usr/bin/env python3
"""Calques des images d'Ivan. Usage (dossier projet) : calques.py <Mourinho + Endrick> <détourage RVM.png> <Endrick Milan>
→ a/fond.jpg (stade, sans personne), a/mou.png, a/end.png, a/croix.png (croix rouge de l'image), a/milan.jpg (bande noire du haut retirée)"""
import sys,cv2,numpy as np
sys.path.insert(0,'../../tools');from calques_lib import plate
A,AM,MI=sys.argv[1:4];J=[cv2.IMWRITE_JPEG_QUALITY,94];im=cv2.resize(cv2.imread(A),(1080,1920),interpolation=cv2.INTER_LANCZOS4);a=cv2.resize(cv2.imread(AM,-1)[...,3],(1080,1920));k=1080/941
def pol(pts,b=3):m=np.zeros((1920,1080),'uint8');cv2.fillPoly(m,[np.array(pts).round().astype(int)],255,cv2.LINE_AA);return cv2.GaussianBlur(m,(b,b),0)
semelle=pol(np.array([(77,1428),(92,1405),(125,1400),(160,1405),(215,1440),(290,1500),(328,1555),(334,1585),(300,1591),(250,1592),(200,1562),(140,1545),(95,1505),(78,1460)])*k)
# Endrick : contour à la main côté Mourinho (coordonnées d'un agrandissement ×1,6), affiné par GrabCut dans une bande de ±11 px
z=[(576,35),(500,75),(455,115),(430,170),(430,230),(450,280),(472,315),(474,350),(490,392),(500,405),(440,420),(330,490),(270,560),(243,630),(245,690),(265,780),(300,900),(300,960),(270,1080),(170,1100),(110,1150),(72,1230)]
E=pol([(180+x/1.6,740+y/1.6) for x,y in z]+[(205,1562),(140,1580),(70,1600),(70,1900),(1060,1900),(1060,1000),(800,770)],1)
er=lambda m:cv2.erode(m,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(23,23)));g=np.where(E>127,cv2.GC_PR_FGD,cv2.GC_PR_BGD).astype('uint8');g[er(E)>0]=1;g[er(255-E)>0]=0
y0,y1,x0,x1=740,1545,200,540;r=im[y0:y1,x0:x1].copy();gm=g[y0:y1,x0:x1].copy();cv2.grabCut(r,gm,None,np.zeros((1,65)),np.zeros((1,65)),6,cv2.GC_INIT_WITH_MASK)
q=cv2.medianBlur(((gm==1)|(gm==3)).astype('uint8')*255,9);E[y0:y1,x0:x1]=q;E=np.clip((cv2.GaussianBlur(E,(5,5),0).astype('f')-60)*255/130,0,255)
net=lambda a:np.clip((a.astype('f')-25)*255/215,0,255).astype('uint8');a=net(a);e=np.maximum(np.minimum(a,E).astype('uint8'),semelle);m=np.minimum(a,255-E).astype('uint8')
n,l,st,_=cv2.connectedComponentsWithStats((m>40).astype('uint8'));
for i in range(1,n):
  if st[i,4]<2500:m[l==i]=0
cv2.imwrite('a/fond.jpg',plate(im,np.maximum(e,m),25),J)
# derrière Endrick, Mourinho garde quelques pixels de plus (les deux calques bougent à peine)
mi=plate(im,e,21);m2=np.maximum(m,np.where((cv2.dilate(m,np.ones((31,31)))>128)&(e>0),255,0).astype('uint8'));cv2.imwrite('a/mou.png',np.dstack([np.where((e>0)[...,None],mi,im),cv2.GaussianBlur(m2,(3,3),0)]));cv2.imwrite('a/end.png',np.dstack([im,e]))
c=im[1585:1700,880:995];h=cv2.cvtColor(c,cv2.COLOR_BGR2HSV);vert=((h[...,0]>28)&(h[...,0]<80)&(h[...,1]>70)).astype('uint8');o=cv2.morphologyEx(1-vert,cv2.MORPH_OPEN,np.ones((5,5)));n,l,st,cn=cv2.connectedComponentsWithStats(o);i=l[57,57];o=(l==i).astype('uint8')*255;print('croix',st[i],cn[i]);cv2.imwrite('a/croix.png',np.dstack([c,cv2.GaussianBlur(o,(3,3),0)]))
x=cv2.imread(MI)[10:];cv2.imwrite('a/milan.jpg',x,J);print('milan',x.shape)
