# Calques de la photo Donnarumma / Rulli : a/rulli.png (détouré) + a/fond.jpg (photo sans Rulli), échelle ×3
import sys,subprocess,cv2,numpy as np
sys.path.insert(0,'../../tools');import calques_lib as L
from PIL import Image
im=cv2.imread('a/photo.jpg');Image.open('a/photo.jpg').convert('RGB').crop((240,380,800,945)).save('/tmp/ru.png')
subprocess.run(['python3','../../tools/detourage_isnet.py','isnet-general-use','/tmp/ru.png','/tmp/ru_a.png'],check=True,capture_output=True)
a=np.zeros(im.shape[:2],'uint8');a[380:945,240:800]=cv2.imread('/tmp/ru_a.png',-1)[...,3];a=L.solid(a)
S=3;up=lambda x:cv2.resize(x,None,fx=S,fy=S,interpolation=cv2.INTER_LANCZOS4)
g=up(im);g=np.clip(g+.45*(g.astype('f')-cv2.GaussianBlur(g,(0,0),2.2)),0,255).astype('uint8')
A=cv2.GaussianBlur(cv2.resize(a,None,fx=S,fy=S,interpolation=cv2.INTER_CUBIC),(0,0),1.6);A=np.clip((A.astype('f')-70)*1.55,0,255).astype('uint8')
L.save('a/rulli.png',g[390*S:,255*S:795*S],A[390*S:,255*S:795*S]);p=L.plate(im,a,25);P=up(p);L.save('a/fond.jpg',P)
L.planche(['a/rulli.png','a/fond.jpg'],'/tmp/p.jpg')
