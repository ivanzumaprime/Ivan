#!/usr/bin/env python3
"""Tête et menton image par image avec MediaPipe (quand YuNet n'est pas téléchargeable : le modèle vient de storage.googleapis.com) → facetrack.js + mentontrack.js, mêmes formats que tete_lissage.py et menton_lissage.py.
Modèle : https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task → $IVAN_MODELES (défaut ~/.cache/ivan-models). pip install mediapipe ; apt libegl1 libgles2.
Usage (dossier projet, images du montage dans fr/, coupes dans cuts.json) :
  visage_mediapipe.py mesure PART N      → visage_PART.json (lancer N processus en parallèle, PART = 0…N-1)
  visage_mediapipe.py lisse N            → facetrack.js, mentontrack.js"""
import sys,os,json,numpy as np
MOD=os.path.join(os.path.expanduser(os.environ.get('IVAN_MODELES','~/.cache/ivan-models')),'face_landmarker.task')
def detecteur(pose=True):
  import mediapipe as mp
  from mediapipe.tasks import python as mpp
  from mediapipe.tasks.python import vision
  return mp,vision.FaceLandmarker.create_from_options(vision.FaceLandmarkerOptions(base_options=mpp.BaseOptions(model_asset_path=MOD),num_faces=1,output_facial_transformation_matrixes=pose,min_face_detection_confidence=.4,min_face_presence_confidence=.4))
def mesure(p,n):
  """par image : [menton y, nez x, nez y, centre x (milieu des bords du visage), yeux x, largeur, front y, bouche y, lacet] en px 1080×1920"""
  import cv2;cv2.setNumThreads(1);mp,d=detecteur();F=sorted(f for f in os.listdir('fr') if f.endswith('.jpg'));R={}
  for i in range(p,len(F),n):
    r=d.detect(mp.Image(image_format=mp.ImageFormat.SRGB,data=cv2.cvtColor(cv2.resize(cv2.imread('fr/'+F[i]),(720,1280),interpolation=cv2.INTER_AREA),cv2.COLOR_BGR2RGB)))
    if not r.face_landmarks:R[i+1]=None;continue
    L=np.array([[q.x*1080,q.y*1920] for q in r.face_landmarks[0]]);m=np.array(r.facial_transformation_matrixes[0]);yaw=float(np.degrees(np.arctan2(m[0,2],m[2,2])))
    R[i+1]=[round(float(v),1) for v in (L[152,1],L[1,0],L[1,1],(L[234,0]+L[454,0])/2,(L[33,0]+L[133,0]+L[362,0]+L[263,0])/4,abs(L[454,0]-L[234,0]),L[10,1],(L[13,1]+L[14,1])/2,yaw)]
  json.dump(R,open(f'visage_{p}.json','w'));print(p,len(R),'images, sans visage :',sum(v is None for v in R.values()),flush=True);os._exit(0)
def lisse(N,Y=1030):
  from scipy.ndimage import gaussian_filter1d as gf,median_filter as mf,maximum_filter1d as mx
  R={};[R.update(json.load(open(f'visage_{k}.json'))) for k in range(N)];C=json.load(open('cuts.json'));n=round(C[-1]*30);A=np.full((n,9),np.nan)
  for k,v in R.items():
    if v and int(k)<=n:A[int(k)-1]=v
  ok=~np.isnan(A[:,0]);print('images',n,'sans visage',int((~ok).sum()))
  for j in range(9):A[:,j]=np.interp(np.arange(n),np.where(ok)[0],A[ok,j])
  T=[];CH=np.zeros(n);SC=[]
  for a,b in zip(C[:-1],C[1:]):
    a,b=round(a*30),round(b*30);x,y=[gf(mf(A[a:b,j],5,mode='nearest'),5,mode='nearest') for j in (3,2)];T+=[[round(float(p),1),round(float(q),1)] for p,q in zip(x,y)]
    s=gf(mx(mf(A[a:b,0],5,mode='nearest'),9,mode='nearest'),6,mode='nearest');CH[a:b]=s;SC.append(round(float((1920-Y)/(1920-s.max())),4));print(f'{a/30:6.2f} x {x.min():.0f}-{x.max():.0f} menton {A[a:b,0].min():.0f}-{A[a:b,0].max():.0f} zoom mini {SC[-1]}')
  open('facetrack.js','w').write('const TRACK='+json.dumps(T)+';\nconst CUTS='+json.dumps(C[:-1])+';\n');open('mentontrack.js','w').write(f'const CHIN={[round(float(v),1) for v in CH]},CHINSC={SC},CHINY={Y};')
if __name__=='__main__':mesure(int(sys.argv[2]),int(sys.argv[3])) if sys.argv[1]=='mesure' else lisse(int(sys.argv[2]))
