#!/usr/bin/env python3
"""Détourage de tout un montage (RobustVideoMatting), prise par prise : la mémoire du modèle repart à zéro à chaque coupe, le cœur garde les pixels d'origine, seuls les bords sont décontaminés. → fg/%04d.webp (RGBA, même taille que fr/)
Modèle : https://github.com/PeterL1n/RobustVideoMatting/releases/download/v1.0.0/rvm_mobilenetv3_fp32.onnx → $IVAN_MODELES/rvm.onnx (défaut ~/.cache/ivan-models)
Usage (dossier projet, fr/ et cuts.json prêts) : detourage_prises.py PART N [prises]   (prises : numéros à traiter, ex. 0,3,4 ; toutes par défaut ; lancer N processus en parallèle ; ≈ 2 images/s par cœur)"""
import sys,os,cv2,json,time,numpy as np,onnxruntime as ort
from PIL import Image
part,n=int(sys.argv[1]),int(sys.argv[2]);os.makedirs('fg',exist_ok=True);cv2.setNumThreads(1)
C=[round(c*30) for c in json.load(open('cuts.json'))];B=[[0,[]] for _ in range(n)]
PR=[int(v) for v in sys.argv[3].split(',')] if len(sys.argv)>3 else range(len(C)-1)
for a,b in sorted([(C[k],C[k+1]) for k in PR],key=lambda t:t[0]-t[1]):q=min(B,key=lambda z:z[0]);q[0]+=b-a;q[1].append((a,b))
so=ort.SessionOptions();so.intra_op_num_threads=so.inter_op_num_threads=1
S=ort.InferenceSession(os.path.join(os.path.expanduser(os.environ.get('IVAN_MODELES','~/.cache/ivan-models')),'rvm.onnx'),so,providers=['CPUExecutionProvider']);ds=np.array([.5],np.float32);t0=time.time();k=0
for a,b in sorted(B[part][1]):
  rec=[np.zeros([1,1,1,1],np.float32)]*4
  for j,i in enumerate([a+1]*3+list(range(a+1,b+1))):
    o=cv2.imread(f'fr/{i:04d}.jpg')[:,:,::-1];E=(1080,1920) if o.shape[1]>1100 else (720,1280);x=(cv2.resize(o,E,interpolation=cv2.INTER_AREA).astype(np.float32)/255).transpose(2,0,1)[None]
    f,p,*rec=S.run([],{'src':x,'r1i':rec[0],'r2i':rec[1],'r3i':rec[2],'r4i':rec[3],'downsample_ratio':ds*720/E[0]})
    if j<3:continue
    f,p=[cv2.resize((v.clip(0,1)*255).astype(np.uint8),(o.shape[1],o.shape[0]),interpolation=cv2.INTER_CUBIC) for v in (f[0].transpose(1,2,0),p[0,0])];w=np.clip((p.astype(np.float32)/255-.90)/.09,0,1)[...,None]
    Image.fromarray(np.dstack([(o*w+f*(1-w)).astype(np.uint8),p])).save(f'fg/.{part}.webp','WEBP',quality=90,method=0);os.replace(f'fg/.{part}.webp',f'fg/{i:04d}.webp');k+=1
print('OK',part,k,f'{time.time()-t0:.0f} s')
