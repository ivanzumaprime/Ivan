# Usage (dans le dossier projet) : python tete_lissage.py → facetrack.js (TRACK + CUTS) à partir de faces.json et cuts.json
# Lissage du suivi de tête par prise (σ 0,16 s, 0,05 s près d'une coupe), rejet des fausses détections.
import json,numpy as np
raw=json.load(open('faces.json'))
F=[(t,v) for t,v in raw if v and 780<v[1]<1060]
xs=np.array([v[0] for _,v in F]); med=np.array([np.median(xs[max(0,i-7):i+8]) for i in range(len(xs))])
F=[(t,v) for (t,v),m in zip(F,med) if abs(v[0]-m)<60]
cuts=json.load(open('cuts.json')); end=cuts[-1]; out=[]
for t in np.arange(0,end+0.05,1/30):
    k=max(i for i,c in enumerate(cuts[:-1]) if t>=c-1e-6); a=cuts[k]; b=cuts[k+1]
    sig=0.05 if (t-a<0.12 or b-t<0.12) else 0.16
    pts=[(s,v) for s,v in F if a-1e-6<=s<b-1e-6 and abs(s-t)<0.8] or [min(F,key=lambda p:abs(p[0]-t))]
    w=np.array([np.exp(-((s-t)/sig)**2/2) for s,_ in pts])+1e-12
    X=np.array([v[0] for _,v in pts]); Y=np.array([v[1] for _,v in pts])
    out.append([round(float((w*X).sum()/w.sum()),1),round(float((w*Y).sum()/w.sum()),1)])
open('facetrack.js','w').write('const TRACK='+json.dumps(out)+';\nconst CUTS='+json.dumps(cuts[:-1])+';\n')
X=[o[0] for o in out]; print('x',min(X),max(X))
