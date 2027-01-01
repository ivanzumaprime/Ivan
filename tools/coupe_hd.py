#!/usr/bin/env python3
"""Coupe un rush HD aux points déjà choisis (coupe.json et cuts.json du projet), 4 prises en parallèle : fr/%04d.jpg (1440×2560) + cut.wav (48 kHz, niveaux égalisés) + cut16k.wav.
Usage (dossier contenant rush.mp4) : coupe_hd.py <dossier projet> [décalage du son en s]
Décalage : 0.044 pour un fichier d'origine DJI Mimo (silence de l'encodeur AAC) ; 0 pour la version reçue dans le chat. À vérifier en comparant les deux sons."""
import sys,json,subprocess,os,wave,numpy as np
from concurrent.futures import ThreadPoolExecutor
P=sys.argv[1].rstrip('/')+'/';DA=float(sys.argv[2]) if len(sys.argv)>2 else 0;S=json.load(open(P+'coupe.json'));C=[round(c*30) for c in json.load(open(P+'cuts.json'))];N=[b-a for a,b in zip(C,C[1:])]
for d in ('fr','seg'):os.makedirs(d,exist_ok=True)
subprocess.run('ffmpeg -v error -y -i rush.mp4 -map 0:a:0 -ac 1 -ar 16000 audio16k.wav',shell=True,check=True)
w=wave.open('audio16k.wav');a=np.frombuffer(w.readframes(w.getnframes()),np.int16).astype('f')/32768;L=[]
for (s,_),n in zip(S,N):
  x=a[int((s+DA)*16000):int((s+DA+n/30)*16000)];d=np.array([np.mean(x[i:i+800]**2) for i in range(0,len(x)-800,400)]);v=d[d>d.max()*10**(-2.6)];L.append(10*np.log10(v.mean()))
c=sorted(L)[len(L)*2//3];G=[max(-10,min(10,c-l)) for l in L]
def go(i):
  s=S[i][0];n=N[i];d=n/30
  subprocess.run(['ffmpeg','-v','error','-y','-threads','2','-ss',f'{s:.4f}','-i','rush.mp4','-t',f'{d+.2:.4f}','-map','0:v:0','-vf','fps=30,scale=1440:2560:flags=lanczos+accurate_rnd:out_range=pc,format=yuvj420p','-frames:v',str(n),'-q:v','2','-start_number',str(C[i]+1),'fr/%04d.jpg'],check=True)
  subprocess.run(['ffmpeg','-v','error','-y','-ss',f'{s+DA:.4f}','-i','rush.mp4','-map','0:a:0','-t',f'{d:.4f}','-af',f'atrim=0:{d:.4f},volume={G[i]:.2f}dB,alimiter=limit=0.9:level=false,afade=t=in:d=0.04,afade=t=out:st={d-.05:.4f}:d=0.05,apad=whole_dur={d:.4f}','-c:a','pcm_s16le','-ar','48000',f'seg/{i:02d}.wav'],check=True)
with ThreadPoolExecutor(4) as ex:list(ex.map(go,sorted(range(len(S)),key=lambda i:-N[i])))
open('list.txt','w').write(''.join(f"file 'seg/{i:02d}.wav'\n" for i in range(len(S))))
subprocess.run('ffmpeg -v error -y -f concat -safe 0 -i list.txt -c copy cut.wav && ffmpeg -v error -y -i cut.wav -ac 1 -ar 16000 cut16k.wav',shell=True,check=True)
print('images',len(os.listdir('fr')),C[-1],'gains',[round(float(g),1) for g in G])
