import sys,numpy as np,onnxruntime as ort
from PIL import Image
import os
def run(model,im):
  if 'isnet' in model: sz,mean,std=1024,(.5,.5,.5),(1,1,1)
  else: sz,mean,std=(1024 if 'biref' in model else 320),(.485,.456,.406),(.229,.224,.225)
  s=ort.InferenceSession(model,providers=['CPUExecutionProvider'])
  a=np.array(im.convert('RGB').resize((sz,sz),Image.LANCZOS)).astype('float32')
  a=a/a.max(); a=((a-mean)/std).transpose(2,0,1)[None].astype('float32')
  o=s.run(None,{s.get_inputs()[0].name:a})
  o=(o[-1] if 'biref' in model else o[0]).squeeze()
  if 'biref' in model:o=1/(1+np.exp(-o))
  o=(o-o.min())/(o.max()-o.min()); return Image.fromarray((o*255).astype('uint8')).resize(im.size,Image.LANCZOS)
m,src,dst=sys.argv[1:4]; im=Image.open(src).convert('RGB'); A=run('/tmp/rmbg/'+m+'.onnx',im); o=im.convert('RGBA'); o.putalpha(A); o.save(dst); print(dst,A.getbbox())
