#!/usr/bin/env python3
"""Musique de fond nivelée à -29 LUFS. Usage (dossier projet) : musique_fond.py ../../assets/music/X.m4a DUREE [--constant] → music_bed.m4a + entrée dans sfx.json
--constant : pour un morceau qui monte beaucoup (> 6 dB) ; le volume court terme (3 s) est ramené au même niveau du début à la fin."""
import sys,json,subprocess as sp,re
f,D=sys.argv[1],float(sys.argv[2])
sp.run(['ffmpeg','-v','error','-y','-i',f,'-vn','-t',str(D),'-af',f'dynaudnorm=f=500:g=15:p=0.5:m=4:r=0,afade=t=out:st={D-1:.4f}:d=1','-ar','48000','-c:a','aac','-b:a','192k','music_bed.m4a'],check=True)
if '--constant' in sys.argv:
  import numpy as np
  F=f'atrim=0:{D},aresample=48000';e=sp.run(['ffmpeg','-hide_banner','-i',f,'-af',F+',adelay=1500:all=1,apad=pad_dur=3,ebur128','-f','null','-'],capture_output=True,text=True).stderr
  q=[(float(t)-3.0,float(v)) for t,v in re.findall(r't:\s*([\d.]+)\s+TARGET.*?S:\s*(-?[\d.]+)',e) if float(v)>-60];T,V=np.array([x for x in q if 1<x[0]<D-2.5]).T # niveau sur 3 s, recentré
  n=int(D*10)+1;t=np.arange(n)/10;G=np.clip(-20-np.interp(t,T,V),-14,10);k=np.exp(-.5*(np.arange(-40,41)/10)**2);G=np.convolve(np.pad(G,40,mode='edge'),k/k.sum(),'valid')
  x=np.frombuffer(sp.run(['ffmpeg','-v','error','-i',f,'-vn','-af',F,'-ac','2','-f','f32le','-'],capture_output=True).stdout,np.float32).reshape(-1,2);x=x*(10**(np.interp(np.arange(len(x))/48000,t,G)/20))[:,None]
  sp.run(['ffmpeg','-v','error','-y','-f','f32le','-ar','48000','-ac','2','-i','-','-af',f'alimiter=limit=0.9:level=false,afade=t=out:st={D-1:.4f}:d=1','-c:a','aac','-b:a','192k','music_bed.m4a'],input=x.astype('f4').tobytes(),check=True)
e=sp.run(['ffmpeg','-hide_banner','-i','music_bed.m4a','-t',str(D-1),'-af','ebur128','-f','null','-'],capture_output=True,text=True).stderr
L=float(re.findall(r'I:\s+(-?[\d.]+) LUFS',e)[-1]);S=[float(x) for x in re.findall(r'S:\s*(-?[\d.]+)',e)];g=round(10**((-29-L)/20),3)
j=[x for x in json.load(open('sfx.json')) if 'music' not in x['file']];j.insert(0,{'file':'music_bed.m4a','t':0,'gain':g});json.dump(j,open('sfx.json','w'))
print(f,'LUFS',L,'gain',g,'court terme max',round(max(S)-29-L,1))
