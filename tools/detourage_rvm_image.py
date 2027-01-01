#!/usr/bin/env python3
"""Détoure les personnes d'une image fixe avec RobustVideoMatting (secours quand le modèle de detourage_isnet.py n'est pas téléchargeable). Modèle : voir detourage_prises.py
Usage : detourage_rvm_image.py image sortie.png [0.35]   (le dernier nombre règle la finesse : 0,35 à 0,4 pour une affiche) → PNG RGBA de 1080 px de large"""
import sys,os,cv2,numpy as np,onnxruntime as ort
im=cv2.imread(sys.argv[1]);h,w=im.shape[:2];S=ort.InferenceSession(os.path.join(os.path.expanduser(os.environ.get('IVAN_MODELES','~/.cache/ivan-models')),'rvm.onnx'),providers=['CPUExecutionProvider'])
x=cv2.resize(im,(1080,round(h*1080/w)),interpolation=cv2.INTER_AREA)[:,:,::-1].astype('f')/255;x=x.transpose(2,0,1)[None];rec=[np.zeros([1,1,1,1],np.float32)]*4;ds=np.array([float(sys.argv[3]) if len(sys.argv)>3 else .35],np.float32)
for k in range(6):f,p,*rec=S.run([],{'src':x,'r1i':rec[0],'r2i':rec[1],'r3i':rec[2],'r4i':rec[3],'downsample_ratio':ds}) # quelques passes : la mémoire du modèle se stabilise
cv2.imwrite(sys.argv[2],np.dstack([(f[0].transpose(1,2,0).clip(0,1)*255).astype('uint8')[:,:,::-1],(p[0,0].clip(0,1)*255).astype('uint8')]));print('OK',sys.argv[2])
