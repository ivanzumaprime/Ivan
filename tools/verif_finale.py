#!/usr/bin/env python3
"""Contrôle avant envoi : retranscrit la vidéo finale (doublons), liste les silences ≥ 0,28 s, mesure le centrage de la tête. Usage : verif_finale.py video.mp4"""
import sys,os,subprocess,numpy as np,cv2
from faster_whisper import WhisperModel
f=sys.argv[1];a=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f,'-vn','-ac','1','-ar','16000','-f','s16le','-'],capture_output=True).stdout,np.int16).astype('f')/32768
db=np.array([20*np.log10(np.sqrt(np.mean(a[i:i+160]**2))+1e-6) for i in range(0,len(a)-160,160)]);g=[];c=None
for k,x in enumerate(db>-40):
  if not x and c is None:c=k
  if x and c is not None:
    if k-c>=28:g.append((c/100,(k-c)/100))
    c=None
print(f,'silences',g);m=WhisperModel('/tmp/wm/model',device='cpu',compute_type='int8')
print(' '.join(s.text for s in m.transcribe(a,language='fr',beam_size=5,condition_on_previous_text=False)[0]))
d=cv2.FaceDetectorYN.create(os.path.expanduser('~/.cache/ivan-models/yunet.onnx'),"",(540,960),0.7);cap=cv2.VideoCapture(f);X=[];i=0
while True:
  ok,fr=cap.read()
  if not ok:break
  if i%5==0:
    _,r=d.detect(cv2.resize(fr,(540,960)))
    if r is not None:
      b=max(r,key=lambda b:b[2]*b[3])*2
      if 250<b[2]<520 and abs(b[0]+b[2]/2-540)<120:X.append((i/30,b[0]+b[2]/2-540))
  i+=1
X=np.array(X);print('tête',len(X),'écart moyen',abs(X[:,1]).mean().round(1),'max',X[abs(X[:,1]).argmax()].round(1))
