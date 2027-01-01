# Détourage vidéo d'Ivan, cheveux compris (RobustVideoMatting, ONNX) : permet de placer des éléments DERRIÈRE lui dans sa vraie chambre.
# Usage : python3 ../../tools/detourage_video.py <dossier fr> <dossier fg> <debut> <fin> [0.375]   (images 1-based incluses) → fg/%04d.webp (RGBA)
# Modèle : https://github.com/PeterL1n/RobustVideoMatting/releases/download/v1.0.0/rvm_mobilenetv3_fp32.onnx → /tmp/rvm/  (≈ 3 images/s sur 2 cœurs)
import sys,os,cv2,numpy as np,onnxruntime as ort,time
from PIL import Image
src,dst,a,b=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4]); os.makedirs(dst,exist_ok=True)
so=ort.SessionOptions();so.intra_op_num_threads=2
S=ort.InferenceSession('/tmp/rvm/rvm_mobilenetv3_fp32.onnx',so,providers=['CPUExecutionProvider'])
rec=[np.zeros([1,1,1,1],np.float32)]*4; ds=np.array([float(sys.argv[5]) if len(sys.argv)>5 else .375],np.float32); t0=time.time()
idx=[a]*3+list(range(a,b+1))   # amorçage de la mémoire temporelle
for k,n in enumerate(idx):
  im=cv2.imread(f'{src}/{n:04d}.jpg')[:,:,::-1]; im=cv2.resize(im,(720,1280),interpolation=cv2.INTER_AREA)
  x=(im.astype(np.float32)/255).transpose(2,0,1)[None]
  fgr,pha,*rec=S.run([],{'src':x,'r1i':rec[0],'r2i':rec[1],'r3i':rec[2],'r4i':rec[3],'downsample_ratio':ds})
  if k<3: continue
  f=(fgr[0].transpose(1,2,0).clip(0,1)*255).astype(np.uint8);p=(pha[0,0].clip(0,1)*255).astype(np.uint8)
  f=cv2.resize(f,(1080,1920),interpolation=cv2.INTER_LANCZOS4);p=cv2.resize(p,(1080,1920),interpolation=cv2.INTER_CUBIC)
  tmp=f'{dst}/.{n:04d}.webp';Image.fromarray(np.dstack([f,p])).save(tmp,'WEBP',quality=92,method=2);os.replace(tmp,f'{dst}/{n:04d}.webp')
  if k%60==0: print(n,f'{time.time()-t0:.0f}s',flush=True)
print('OK',round(time.time()-t0),'s')
