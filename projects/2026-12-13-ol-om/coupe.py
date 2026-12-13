# Coupe segment par segment (le rush HEVC 1728x3072 ne tient pas en mémoire en une seule passe)
import json,subprocess
R=open('rush.txt').read().strip(); S=json.load(open('segs.json')); L=[]
for i,(s,e) in enumerate(S):
    d=e-s; n=round(d*30)
    subprocess.run(['ffmpeg','-nostdin','-v','error','-y','-ss',f'{s:.4f}','-i',R,'-t',f'{d+0.3:.4f}','-map','0:v:0','-map','0:a:0',
      '-vf',f'fps=30,scale=1080:1920:flags=lanczos,trim=end_frame={n},setpts=PTS-STARTPTS',
      '-af',f'atrim=end={n/30:.4f},asetpts=PTS-STARTPTS,afade=t=in:d=0.04,afade=t=out:st={n/30-0.05:.4f}:d=0.05',
      '-c:v','libx264','-crf','14','-preset','fast','-c:a','pcm_s16le','-ar','44100',f'part{i}.mov'],check=True)
    L.append(f"file 'part{i}.mov'")
open('list.txt','w').write('\n'.join(L)+'\n')
subprocess.run(['ffmpeg','-nostdin','-v','error','-y','-f','concat','-safe','0','-i','list.txt','-c','copy','cut.mov'],check=True)
