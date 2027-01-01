#!/usr/bin/env python3
"""Pose 3D de la tête (matrice MediaPipe, caméra à 63° de champ vertical) → a/pose.js : window.POSE = {image: 16 valeurs rangées par ligne}, lissée. Sert à poser un objet 3D sur la tête (toque de « Bonne année 2027 »).
Usage (dossier projet) : pose_tete.py i0 i1   (numéros d'images du montage, base 0 ; images fr/%04d.jpg en base 1). Modèle : voir visage_mediapipe.py"""
import sys,json,cv2,numpy as np
from scipy.ndimage import gaussian_filter1d as gf
from scipy.spatial.transform import Rotation as Ro
from visage_mediapipe import detecteur
i0,i1=int(sys.argv[1]),int(sys.argv[2]);mp,d=detecteur();T=[];Q=[]
for i in range(i0,i1+1):
  m=np.array(d.detect(mp.Image(image_format=mp.ImageFormat.SRGB,data=cv2.cvtColor(cv2.resize(cv2.imread(f'fr/{i+1:04d}.jpg'),(720,1280),interpolation=cv2.INTER_AREA),cv2.COLOR_BGR2RGB))).facial_transformation_matrixes[0]);s=np.cbrt(np.linalg.det(m[:3,:3]));q=Ro.from_matrix(m[:3,:3]/s).as_quat();Q.append(q if not Q or np.dot(q,Q[-1])>0 else -q);T.append([*m[:3,3],s])
T=gf(np.array(T),1.6,axis=0,mode='nearest');Q=gf(np.array(Q),1.8,axis=0,mode='nearest');D={}
for k,i in enumerate(range(i0,i1+1)):
  m=np.eye(4);m[:3,:3]=Ro.from_quat(Q[k]/np.linalg.norm(Q[k])).as_matrix()*T[k,3];m[:3,3]=T[k,:3];D[i]=[round(float(v),5) for v in m.ravel()]
open('a/pose.js','w').write('window.POSE='+json.dumps(D)+';');print('pose',len(D),'images')
