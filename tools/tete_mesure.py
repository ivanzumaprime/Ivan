# Usage (dans le dossier projet, images du cut dans fr/) : python tete_mesure.py → faces.json
# Centre de tête robuste : médiane (centre de la boîte, milieu des yeux, yeux − compensation de profil bornée à ±40 px)
import cv2,json,glob,os,numpy as np
d=cv2.FaceDetectorYN.create(os.path.expanduser('~/.cache/ivan-models/yunet.onnx'),"",(540,960),0.7)
out=[]
for i,f in enumerate(sorted(glob.glob('fr/*.jpg'))):
    _,r=d.detect(cv2.resize(cv2.imread(f),(540,960)))
    if r is None or len(r)==0: out.append([round(i/30,3),None]); continue
    b=max(r,key=lambda b:b[2]*b[3])*2
    ex=(b[4]+b[6])/2; yaw=b[8]-ex-12
    comp=5*(abs(yaw)-10)*(1 if yaw>0 else -1) if abs(yaw)>10 else 0
    comp=max(-40,min(40,comp))
    out.append([round(i/30,3),[float(np.median([b[0]+b[2]/2,ex,ex-comp])),float(b[9])]])
json.dump(out,open('faces.json','w'))
