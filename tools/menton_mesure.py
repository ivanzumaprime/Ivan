#!/usr/bin/env python3
"""Menton par rapport aux sous-titres. Usage : menton_mesure.py SOURCE(dossier d'images, fr ou out) [subpng]
Sans subpng : écrit menton.json (y du bas du visage, par image). Avec subpng : liste les groupes qui touchent le menton."""
import sys,os,json,numpy as np,cv2
D=sys.argv[1];F=sorted(os.listdir(D));d=cv2.FaceDetectorYN.create(os.path.expanduser('~/.cache/ivan-models/yunet.onnx'),"",(540,960),0.6);R=[];bad=[]
for i,f in enumerate(F):
  im=cv2.imread(f'{D}/{f}');_,r=d.detect(cv2.resize(im,(540,960)));v=None
  if r is not None:
    b=max(r,key=lambda b:b[2]*b[3])*2
    if b[2]>230: v=[float(b[1]+b[3]),float(b[9]),float((b[11]+b[13])/2),float(b[2]),float(b[0]+b[2]/2)]
  R.append(v)
  if len(sys.argv)>2 and v:
    p=f'{sys.argv[2]}/sub_{i:05d}.png'
    if os.path.exists(p):
      a=cv2.imread(p,-1)[...,3];ys=np.where((a>250).sum(1)>8)[0]
      if len(ys) and ys[0]<v[0]: bad.append((i,round(v[0]-ys[0]),int(ys[0])))
json.dump(R,open('/tmp/menton_'+os.path.basename(os.getcwd())+'_'+D+'.json','w'))
g=[]
for i,o,y in bad:
  if g and i-g[-1][1]<=2:g[-1][1]=i;g[-1][2]=max(g[-1][2],o)
  else:g.append([i,i,o])
print(os.path.basename(os.getcwd()),len(F),'images ; touchent le menton :',len(bad),'; passages (s, s, px) :',[(round(a/30,2),round(b/30,2),o) for a,b,o in g])
