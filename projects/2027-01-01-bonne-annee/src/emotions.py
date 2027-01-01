#!/usr/bin/env python3
"""« Toutes les émotions » : six vraies réactions d'Ivan prises dans les chutes du rush (540×640, 48 images à 30 i/s), visage centré (MediaPipe).
Usage (dossier projet) : python3 src/emotions.py rush.mp4 modele_face_landmarker.task   → emo/<k>_<ii>.jpg"""
import sys,cv2,numpy as np,subprocess,mediapipe as mp
from mediapipe.tasks import python as mpp
from mediapipe.tasks.python import vision
T=[('joie',90.55,1.0),('choc',232.95,1.05),('tristesse',303.10,1.0),('degout',246.25,1.0),('regard',330.0,1.12),('douleur',201.05,1.0)];N=48
d=vision.FaceLandmarker.create_from_options(vision.FaceLandmarkerOptions(base_options=mpp.BaseOptions(model_asset_path=sys.argv[2]),num_faces=1,min_face_detection_confidence=.3,min_face_presence_confidence=.3))
for k,(n,t0,z) in enumerate(T):
  r=subprocess.run(['ffmpeg','-v','error','-ss',str(t0),'-i',sys.argv[1],'-frames:v',str(N),'-vf','fps=30','-f','rawvideo','-pix_fmt','bgr24','-'],capture_output=True).stdout;F=np.frombuffer(r,'uint8').reshape(-1,640,360,3);X=[]
  for f in F[::4]:
    q=cv2.resize(f,(720,1280),interpolation=cv2.INTER_CUBIC);o=d.detect(mp.Image(image_format=mp.ImageFormat.SRGB,data=cv2.cvtColor(q,cv2.COLOR_BGR2RGB))).face_landmarks
    if o:L=np.array([[p.x*360,p.y*640] for p in o[0]]);X.append([(L[234,0]+L[454,0])/2,(L[10,1]+L[152,1])/2,L[152,1]-L[10,1]])
  x,y,h=np.median(np.array(X),0);s=318*z/h;x0=min(max(0,x-270/s),360-540/s);y0=min(max(0,y-272/s),640-640/s);M=np.float32([[s,0,-x0*s],[0,s,-y0*s]])
  for i,f in enumerate(F):cv2.imwrite(f'emo/{k}_{i:02d}.jpg',cv2.warpAffine(f,M,(540,640),flags=cv2.INTER_LANCZOS4,borderMode=cv2.BORDER_REPLICATE),[1,92])
  print(k,n,len(F),'visage',h.round(),'zoom',round(float(s),2))
