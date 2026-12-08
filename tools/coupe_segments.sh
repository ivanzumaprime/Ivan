#!/bin/zsh
# Usage (dans le dossier projet, avec rush.txt = chemin du rush) : coupe_segments.sh '[[début,fin],...]' → cut.mov, cut16k.wav, fr/, cuts.json
set -e
R=$(cat rush.txt)
echo "$1" > segs.json   # segments [[début, fin], ...] en secondes du rush (choisis avec regions_voix.py)
python3 - <<'PY' > fc.txt
import json
S=json.load(open('segs.json'))
M=[]
for s,e in S:
    if M and s-M[-1][1]<0.25: M[-1][1]=e
    else: M.append([s,e])
S=[[s, s+round((e-s)*30)/30] for s,e in M]
json.dump(S,open('segs.json','w'))
f=[];cat=''
for i,(s,e) in enumerate(S):
    d=e-s
    f.append(f"[0:v]trim=start={s:.4f}:end={e:.4f},setpts=PTS-STARTPTS,fps=30,scale=1080:1920:flags=lanczos,trim=end_frame={round(d*30)}[v{i}]")
    f.append(f"[0:a:0]atrim=start={s:.4f}:end={e:.4f},asetpts=PTS-STARTPTS,afade=t=in:d=0.04,afade=t=out:st={d-0.05:.4f}:d=0.05[a{i}]")
    cat+=f"[v{i}][a{i}]"
f.append(cat+f"concat=n={len(S)}:v=1:a=1[v][a]")
print(';'.join(f))
c=[0];[c.append(round(c[-1]+e-s,4)) for s,e in S]
open('cuts.json','w').write(json.dumps(c))
PY
ffmpeg -v error -y -i "$R" -filter_complex_script fc.txt -map '[v]' -map '[a]' -c:v libx264 -crf 14 -preset fast -c:a pcm_s16le -ar 44100 cut.mov
ffmpeg -v error -y -i cut.mov -ac 1 -ar 16000 cut16k.wav
rm -rf fr; mkdir -p fr; ffmpeg -v error -y -i cut.mov -q:v 2 fr/%04d.jpg
cat cuts.json; echo
