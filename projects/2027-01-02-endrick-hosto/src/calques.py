# Calques : Endrick et Rodrygo (PNG détourés d'Ivan), Mourinho (détouré depuis l'affiche du 30/12)
import glob,subprocess,numpy as np
from PIL import Image
g=lambda p:glob.glob(f'/mnt/user-data/uploads/{p}*')[0]
Image.open(g('9303aba2')).convert('RGBA').save('a/endrick.png');Image.open(g('9f25c834')).convert('RGBA').save('a/rodrygo.png')
for n in('endrick','rodrygo'):
  im=Image.open(f'a/{n}.png');im.resize((im.width//2,im.height//2),Image.LANCZOS).save(f'a/{n}_p.png')
im=Image.open(g('32484a81')).convert('RGB').crop((290,100,920,1600));im.save('/tmp/mou.png')
subprocess.run(['python3','../../tools/detourage_isnet.py','isnet-general-use','/tmp/mou.png','/tmp/mou_a.png'],check=True,capture_output=True)
a=Image.open('/tmp/mou_a.png');A=np.asarray(a).copy();A[...,3]=np.clip((A[...,3].astype('f')-60)*1.6,0,255);Image.fromarray(A).save('a/mourinho.png')
from PIL import ImageDraw
im=Image.open('a/mourinho.png');m=Image.new('L',im.size,255);ImageDraw.Draw(m).polygon([(0,374),(70,374),(92,420),(130,470),(262,482),(262,970),(300,1000),(210,1380),(200,1500),(0,1500)],fill=0)
A=np.asarray(im).copy();A[...,3]=np.minimum(A[...,3],np.asarray(m));Image.fromarray(A).crop((0,20,630,1000)).save('a/mourinho.png')
