# Calques McCourt : bureau (fond sans lui + lui détouré + portefeuille) et McCourt au rat (rat séparé)
import sys,subprocess,cv2,numpy as np
sys.path.insert(0,'../../tools');import calques_lib as L
subprocess.run(['python3','../../tools/detourage_isnet.py','isnet-general-use','a/bureau.png','/tmp/mc_a.png'],check=True,capture_output=True)
im=cv2.imread('a/bureau.png')[...,:3];a=L.solid(cv2.imread('/tmp/mc_a.png',-1)[...,3]);S=1.16;up=lambda x:cv2.resize(x,None,fx=S,fy=S,interpolation=cv2.INTER_CUBIC)
cv2.imwrite('/tmp/mask.png',a);L.save('a/bureau_fond.jpg',up(L.plate(im,a,25)));L.save('a/mccourt.png',up(im),up(a))
r=cv2.imread('/tmp/rat.png',-1) if len(sys.argv)<2 else cv2.imread(sys.argv[1],-1)
m=np.zeros(r.shape[:2],'uint8');cv2.fillPoly(m,[np.array([[360,0],[780,0],[780,140],[700,172],[665,176],[630,160],[618,183],[585,178],[565,172],[520,176],[492,180],[455,193],[433,212],[419,240],[409,268],[394,286],[360,300]])],255,cv2.LINE_AA)
R=r.copy();R[...,3]=np.minimum(r[...,3],cv2.GaussianBlur(m,(3,3),0));L.save('a/rat.png',R[...,:3],R[...,3])
h=r.copy();D=cv2.dilate(m,np.ones((9,9)));DD=cv2.dilate(m,np.ones((31,31)));h[...,3]=np.minimum(r[...,3],255-D)
# sommet du crâne reconstitué sous le rat : ellipse de peau, couleurs prises juste dessous
e=np.zeros(m.shape,'uint8');cv2.ellipse(e,(588,330),(176,168),0,180,360,255,-1,cv2.LINE_AA);fill=cv2.inpaint(r[...,:3],((DD>0)|(r[...,3]<250)).astype('uint8')*255,9,cv2.INPAINT_TELEA);k=((D>0)&(e>0))
h[k,:3]=fill[k];h[k,3]=e[k];L.save('a/mc_rat.png',h[...,:3],h[...,3]);L.planche(['a/mccourt.png','a/bureau_fond.jpg','a/mc_rat.png','a/rat.png'],'/tmp/p.jpg',bg=(190,120,40))
