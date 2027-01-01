# clips des six réactions d'Ivan (540×640, 1,6 s à 30 i/s), visage centré et mesuré sur le clip. Usage : python3 src/emotions.py clips.json  avec [["video.mp4", début_s, grossissement], …] (6 clips)
import cv2,os,sys,json,numpy as np
N=48;det=cv2.FaceDetectorYN.create(os.path.expanduser('~/.cache/ivan-models/yunet.onnx'),'',(540,960),.6);os.makedirs('emo',exist_ok=True)
for k,(p,t0,z) in enumerate(json.load(open(sys.argv[1]))):
  c=cv2.VideoCapture(p);c.set(cv2.CAP_PROP_POS_MSEC,t0*1000);fps=c.get(5);F=[];i=0
  while len(F)<N:
    ok,im=c.read()
    if not ok:break
    if i*30/fps>=len(F):F.append(cv2.resize(im,(1080,1920)))
    i+=1
  X=[]
  for im in F[::6]:
    _,f=det.detect(cv2.resize(im,(540,960)))
    if f is not None:b=max(f,key=lambda q:q[2]*q[3]);X.append((b[0]+b[2]/2,b[1]+b[3]/2,b[3]))
  x,y,h=np.median(np.array(X),0)*2;s=330*z/h;cw,ch=540/s,640/s;x0=min(max(0,x-cw/2),1080-cw);y0=min(max(0,y-ch*.47),1920-ch);M=np.array([[s,0,-x0*s],[0,s,-y0*s]])
  for i,im in enumerate(F):cv2.imwrite(f'emo/{k}_{i:02d}.jpg',cv2.warpAffine(im,M,(540,640),flags=cv2.INTER_AREA if s<1 else cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE),[1,90])
  print(k,p,len(F),'visage',round(h),'zoom',round(s,2))
