# Mots horodatés de la vidéo coupée : chaque segment transcrit seul (Parakeet), décalé de sa position dans le cut
import json,wave,numpy as np,sherpa_onnx,os
md=os.path.expanduser('~/.cache/hyperframes/parakeet/parakeet-tdt-0.6b-v3-int8')
rec=sherpa_onnx.OfflineRecognizer.from_transducer(encoder=f"{md}/encoder.int8.onnx",decoder=f"{md}/decoder.int8.onnx",joiner=f"{md}/joiner.int8.onnx",tokens=f"{md}/tokens.txt",model_type="nemo_transducer",num_threads=4)
w=wave.open('cut16k.wav');sr=w.getframerate();a=np.frombuffer(w.readframes(w.getnframes()),np.int16).astype(np.float32)/32768
C=json.load(open('cuts.json')); W=[]
for s,e in zip(C,C[1:]):
    pad=-0.08; seg=a[int(s*sr):int(e*sr)]  # sans silence ajouté : jetons ≈ 0,08 s en avance
    st=rec.create_stream();st.accept_waveform(sr,seg);rec.decode_stream(st); r=st.result; cur=None
    for tok,ts in zip(r.tokens,r.timestamps):
        T=round(s+max(ts-pad,0.12),2)
        if tok.startswith(" ") or tok.startswith("▁") or cur is None:
            if cur: W.append(cur)
            cur=dict(w=tok.strip("▁ "),s=T,e=round(T+0.08,2))
        else: cur['w']+=tok; cur['e']=round(T+0.08,2)
    if cur: W.append(cur)
for i in range(len(W)-1):
    if W[i+1]['s']>W[i]['s']: W[i]['e']=max(W[i]['e'],min(W[i+1]['s'],W[i]['s']+0.9))
json.dump(W,open('cutwords.json','w'),ensure_ascii=False)
for i,x in enumerate(W): print(i,x['w'],x['s'],x['e'])
