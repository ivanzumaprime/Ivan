# Suivi de tête (même formule que tools/tete_mesure.py) avec le détecteur BlazeFace de MediaPipe (YuNet non téléchargeable)
import mediapipe as mp, json, glob, os, numpy as np
from mediapipe.tasks.python import vision, BaseOptions
det=vision.FaceDetector.create_from_options(vision.FaceDetectorOptions(base_options=BaseOptions(model_asset_path=os.path.expanduser('~/.cache/ivan-models/blaze_face_short_range.tflite')),min_detection_confidence=0.5))
out=[]
for i,f in enumerate(sorted(glob.glob('fr/*.jpg'))):
    im=mp.Image.create_from_file(f); W,H=im.width,im.height
    r=det.detect(im).detections
    if not r: out.append([round(i/30,3),None]); continue
    d=max(r,key=lambda d:d.bounding_box.width*d.bounding_box.height); b=d.bounding_box; k=d.keypoints
    ex=(k[0].x+k[1].x)/2*W; nx=k[2].x*W; ny=k[2].y*H
    yaw=nx-ex-12*0  # même logique : décalage nez / milieu des yeux
    comp=5*(abs(yaw)-10)*(1 if yaw>0 else -1) if abs(yaw)>10 else 0
    comp=max(-40,min(40,comp))
    out.append([round(i/30,3),[float(np.median([b.origin_x+b.width/2,ex,ex-comp])),float(ny)]])
json.dump(out,open('faces.json','w'))
v=[o[1] for o in out if o[1]]; print(len(out),len(v),np.min(v,0),np.max(v,0),np.median(v,0))
