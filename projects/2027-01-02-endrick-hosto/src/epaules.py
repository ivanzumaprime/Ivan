# le détourage perd les bandes roses du maillot sur les épaules : on les remet (couleur du rush), puis on ferme les trous
import cv2,numpy as np
from PIL import Image
K=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(61,61))
for n in list(range(188,356))+list(range(540,667)):
  o=cv2.imread(f'fr/{n:04d}.jpg');f=np.asarray(Image.open(f'fg/{n:04d}.webp').convert('RGBA')).copy();h=cv2.cvtColor(o,cv2.COLOR_BGR2HSV)
  m=((h[...,0]>155)&(h[...,0]<176)&(h[...,1]>110)).astype('uint8');m[:1060]=0;m[1500:]=0;m=cv2.morphologyEx(m,cv2.MORPH_OPEN,np.ones((5,5),'uint8'))
  c=((f[...,3]>150)|(m>0)).astype('uint8');c[:1060]=0;c=cv2.copyMakeBorder(c,0,70,70,70,cv2.BORDER_REPLICATE);c=cv2.morphologyEx(c,cv2.MORPH_CLOSE,K)[:-70,70:-70];c[:1110]=m[:1110]
  a=np.maximum(f[...,3],cv2.GaussianBlur(c*255,(5,5),0));w=((f[...,3]<235)&(c>0))[...,None];f[...,:3]=np.where(w,o[...,::-1],f[...,:3]);f[...,3]=a;Image.fromarray(f).save(f'fg/{n:04d}.webp',quality=92,method=2)
