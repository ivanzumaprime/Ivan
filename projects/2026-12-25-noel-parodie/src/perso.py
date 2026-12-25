# Prépare le perso d'Ivan pour l'animation : corps sans tête ni main, main, micro, et 6 têtes (bouche fermée → ouverte)
import cv2,numpy as np
im=cv2.imread('a/perso.png',cv2.IMREAD_UNCHANGED); im[im[...,3]<12]=0
H,W=im.shape[:2]; yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
soft=lambda d:np.clip(d/3+.5,0,1)                      # bord adouci de 3 px
hand=soft(528-(yy+ (xx-160)*0.12))*soft(226-xx)*(yy>340)*(1-((xx>196)&(yy>486)))
head=soft(396-yy)*soft(558-xx)*(1-hand)
headcut=soft(376-yy)*soft(558-xx)*(1-hand)               # le corps garde le cou sous la tête
hs=im.copy(); hs[(xx>470)&(yy>373)]=0                      # la tête n'emporte pas le col
def lay(m,src=im): o=src.copy(); o[...,3]=(src[...,3]*m).astype(np.uint8); return o
n,lab=cv2.connectedComponents((im[...,3]>25).astype(np.uint8)); mic=cv2.dilate((lab==lab[1000,800]).astype(np.uint8),np.ones((5,5))).astype(np.float32)
cv2.imwrite('a/p_micro.png',lay(mic)); cv2.imwrite('a/p_main.png',lay(hand))
cv2.imwrite('a/p_corps.png',lay((1-headcut)*(1-soft(512-(yy+(xx-160)*0.12))*soft(226-xx)*(yy>340)*(1-((xx>196)&(yy>486))))*(1-mic)))
for i in range(6):
  a=(1-i/5)*24.0                                        # fermeture en px
  cx=497-(yy-300)*0.0; wx=np.clip((xx-436)/44,0,1); wx=wx*wx*(3-2*wx)
  prof=np.interp(yy.ravel(),[292,334],[0,1]).reshape(H,W).astype(np.float32)
  s=cv2.remap(hs,xx,yy+a*wx*prof,cv2.INTER_CUBIC)
  cv2.imwrite(f'a/p_tete{i}.png',lay(head,s))
sh=np.full((420,6*380,3),180,np.uint8)
for i in range(6):
  t=cv2.imread(f'a/p_tete{i}.png',-1)[0:420,200:580];al=t[...,3:]/255.; sh[:,i*380:i*380+380]=(sh[:,i*380:i*380+380]*(1-al)+t[...,:3]*al)
b=np.full((H,W*3,3),180,np.uint8)
for i,n in enumerate(['corps','main','micro']):
  t=cv2.imread(f'a/p_{n}.png',-1);al=t[...,3:]/255.;b[:,i*W:i*W+W]=b[:,i*W:i*W+W]*(1-al)+t[...,:3]*al
b=cv2.resize(b,(sh.shape[1],int(H*sh.shape[1]/(3*W)))); cv2.imwrite('/tmp/perso.jpg',np.vstack([sh,b]))
