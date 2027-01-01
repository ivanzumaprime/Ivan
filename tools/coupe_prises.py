# coupe segment par segment (évite le manque de mémoire du filtre trim sur un long rush) → segs.json, cuts.json, cut.mov, cut16k.wav, fr/
# Usage (dossier projet, rush.mp4 + audio16k.wav présents) : python3 ../../tools/coupe_prises.py "[[début,fin],…]" [--niveau]
# option --niveau : égalise le volume de voix des prises (mesuré sur audio16k.wav du rush, gain par segment borné à ±10 dB)
import json,subprocess,sys
S=json.loads(sys.argv[1]); M=[]
def gains(S):
  import wave,numpy as np
  w=wave.open('audio16k.wav');a=np.frombuffer(w.readframes(w.getnframes()),np.int16).astype('f')/32768;L=[]
  for s,e in S:
    x=a[int(s*16000):int(e*16000)];d=np.array([np.mean(x[i:i+800]**2) for i in range(0,len(x)-800,400)]);v=d[d>d.max()*10**(-2.6)]
    L.append(10*np.log10(v.mean()))
  c=sorted(L)[len(L)*2//3]; return [max(-10,min(10,c-l)) for l in L]
for s,e in S:
  if M and s-M[-1][1]<0.25: M[-1][1]=e
  else: M.append([s,e])
S=[[s,s+round((e-s)*30)/30] for s,e in M]; json.dump(S,open('segs.json','w'))
G=gains(S) if '--niveau' in sys.argv else [0]*len(S)
c=[0]; L=open('list.txt','w')
for i,(s,e) in enumerate(S):
  d=e-s;n=round(d*30)
  subprocess.run(f'ffmpeg -v error -y -ss {s:.4f} -i rush.mp4 -t {d+0.2:.4f} -map 0:v:0 -map 0:a:0 -vf "fps=30,scale=1080:1920:flags=lanczos" -frames:v {n} -af "atrim=0:{d:.4f},volume={G[i]:.2f}dB,alimiter=limit=0.9:level=false,afade=t=in:d=0.04,afade=t=out:st={d-0.05:.4f}:d=0.05" -c:v libx264 -crf 14 -preset fast -c:a pcm_s16le -ar 44100 seg{i}.mov',shell=True,check=True)
  L.write(f"file 'seg{i}.mov'\n"); c.append(round(c[-1]+n/30,4))
L.close(); json.dump(c,open('cuts.json','w'))
subprocess.run('ffmpeg -v error -y -f concat -safe 0 -i list.txt -c copy cut.mov && ffmpeg -v error -y -i cut.mov -ac 1 -ar 16000 cut16k.wav && rm -rf fr && mkdir fr && ffmpeg -v error -y -i cut.mov -q:v 2 fr/%04d.jpg',shell=True,check=True)
print(c); print('gains dB',[round(float(g),1) for g in G])
