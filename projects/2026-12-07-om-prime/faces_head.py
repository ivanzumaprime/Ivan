# Mesure du centre de la TÊTE (pas des yeux) : quand Ivan tourne la tête de profil, les yeux et le nez partent
# d'un côté alors que le crâne reste en place → on compense par l'écart nez–yeux (zone morte ±10 px, facteur 5).
import cv2,json,glob,os
d=cv2.FaceDetectorYN.create(os.path.expanduser('~/.cache/ivan-models/yunet.onnx'),"",(540,960),0.7)
out=[]
for i,f in enumerate(sorted(glob.glob('fr/*.jpg'))):
    _,r=d.detect(cv2.resize(cv2.imread(f),(540,960)))
    if r is None or len(r)==0: out.append([round(i/30,3),None]); continue
    b=max(r,key=lambda b:b[2]*b[3])*2
    ex=(b[4]+b[6])/2; yaw=b[8]-ex-12
    comp=5*(abs(yaw)-10)*(1 if yaw>0 else -1) if abs(yaw)>10 else 0
    out.append([round(i/30,3),[round(float(ex-comp)),round(float(b[9]))]])
json.dump(out,open('faces.json','w'))
print('ok',len(out))
