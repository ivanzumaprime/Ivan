# planche de contrôle : images de test/ avec les sous-titres → /tmp/p.jpg
import os
from PIL import Image,ImageDraw
fs=sorted(os.listdir('test'));W=220;H=391;n=10;R=-(-len(fs)//n)
sh=Image.new('RGB',(W*n,H*R))
for i,f in enumerate(fs):
  k=int(f[:4]);im=Image.open('test/'+f).convert('RGBA');p='subpng/sub_%05d.png'%k
  if os.path.exists(p): im.alpha_composite(Image.open(p).convert('RGBA'))
  im=im.convert('RGB').resize((W,H));ImageDraw.Draw(im).text((4,4),'%.2f'%(k/30),fill=(255,255,0));sh.paste(im,((i%n)*W,(i//n)*H))
sh.save('/tmp/p.jpg')
