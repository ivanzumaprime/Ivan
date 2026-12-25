#!/usr/bin/env python3
"""Musique de fond nivelée à -29 LUFS. Usage (dossier projet) : musique_fond.py ../../assets/music/X.m4a DUREE → music_bed.m4a + entrée dans sfx.json"""
import sys,json,subprocess as sp,re
f,D=sys.argv[1],float(sys.argv[2])
sp.run(['ffmpeg','-v','error','-y','-i',f,'-vn','-t',str(D),'-af',f'dynaudnorm=f=500:g=15:p=0.5:m=4:r=0,afade=t=out:st={D-1:.4f}:d=1','-ar','48000','-c:a','aac','-b:a','192k','music_bed.m4a'],check=True)
e=sp.run(['ffmpeg','-hide_banner','-i','music_bed.m4a','-t',str(D-1),'-af','ebur128','-f','null','-'],capture_output=True,text=True).stderr
L=float(re.findall(r'I:\s+(-?[\d.]+) LUFS',e)[-1]);S=[float(x) for x in re.findall(r'S:\s*(-?[\d.]+)',e)];g=round(10**((-29-L)/20),3)
j=[x for x in json.load(open('sfx.json')) if 'music' not in x['file']];j.insert(0,{'file':'music_bed.m4a','t':0,'gain':g});json.dump(j,open('sfx.json','w'))
print(f,'LUFS',L,'gain',g,'court terme max',round(max(S)-29-L,1))
