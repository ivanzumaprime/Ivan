#!/usr/bin/env python3
"""Contrôle avant envoi avec MediaPipe, sur les images finales : centrage de la tête (x = 540) et menton au-dessus des sous-titres. Modèle : voir visage_mediapipe.py
Usage (dossier projet) : controle_tete.py PART N [pas] ["a-b,c-d" passages sans facecam, en secondes]   (N processus en parallèle) puis : controle_tete.py bilan N"""
import sys,os,json,numpy as np
if sys.argv[1]=='bilan':
  R=sum([json.load(open(f'/tmp/controle_tete_{k}.json')) for k in range(int(sys.argv[2]))],[]);V=[r for r in R if r[1] is not None];e=np.abs(np.array([r[1]-540 for r in V]));m=[(round(r[0]/30,2),round(r[2]-r[3],1)) for r in V if r[3] is not None and r[2]>r[3]]
  print('images mesurées',len(V),'; sans visage :',[round(r[0]/30,2) for r in R if r[1] is None][:20]);print('écart moyen de la tête',e.mean().round(1),'px, 95 %',np.percentile(e,95).round(1),', max',e.max().round(1),'à',round(V[int(e.argmax())][0]/30,2),'s');print('menton sous le haut des sous-titres :',m or 'jamais');sys.exit()
import cv2;from visage_mediapipe import detecteur
p,n=int(sys.argv[1]),int(sys.argv[2]);pas=int(sys.argv[3]) if len(sys.argv)>3 else 2;X=[tuple(map(float,z.split('-'))) for z in sys.argv[4].split(',')] if len(sys.argv)>4 else [];mp,d=detecteur(False);R=[];L=list(range(0,len(os.listdir('out')),pas));cv2.setNumThreads(1)
for i in L[p*len(L)//n:(p+1)*len(L)//n]:
  if any(a<=i/30<b for a,b in X):continue
  o=d.detect(mp.Image(image_format=mp.ImageFormat.SRGB,data=cv2.cvtColor(cv2.resize(cv2.imread(f'out/{i:04d}.jpg'),(540,960),interpolation=cv2.INTER_AREA),cv2.COLOR_BGR2RGB))).face_landmarks
  if not o:R.append([i,None]);continue
  P=np.array([[a.x*1080,a.y*1920] for a in o[0]]);s=cv2.imread(f'subpng/sub_{i:05d}.png',-1);ys=np.where((s[...,3]>250).sum(1)>8)[0] if s is not None else [];R.append([i,float((P[234,0]+P[454,0])/2),float(P[152,1]),int(ys[0]) if len(ys) else None])
json.dump(R,open(f'/tmp/controle_tete_{p}.json','w'));os._exit(0)
