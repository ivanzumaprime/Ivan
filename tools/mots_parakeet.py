#!/usr/bin/env python3
"""Mots calés avec Parakeet quand Whisper n'est pas disponible. Usage (dossier projet, cut16k.wav + cuts.json) : mots_parakeet.py <modèle_parakeet> → mots par prise + pk.json"""
import sys,json,wave,numpy as np,sherpa_onnx
m=sys.argv[1];r=sherpa_onnx.OfflineRecognizer.from_transducer(encoder=f"{m}/encoder.int8.onnx",decoder=f"{m}/decoder.int8.onnx",joiner=f"{m}/joiner.int8.onnx",tokens=f"{m}/tokens.txt",model_type="nemo_transducer",num_threads=2)
w=wave.open('cut16k.wav');a=np.frombuffer(w.readframes(w.getnframes()),np.int16).astype('f')/32768;C=json.load(open('cuts.json'));O=[]
for s,e in zip(C,C[1:]):
  st=r.create_stream();st.accept_waveform(16000,np.concatenate([np.zeros(4000,'f'),a[int(s*16000):int(e*16000)],np.zeros(4000,'f')]));r.decode_stream(st)
  W=[]
  for k,t in zip(st.result.tokens,st.result.timestamps):
    if k.startswith((' ','▁')) or not W: W.append([k.strip(' ▁'),round(s+t-.25,2)])
    else: W[-1][0]+=k
  O+=W;print(f'[{s:.2f}–{e:.2f}]',' '.join(f'{k} {t}' for k,t in W))
json.dump(O,open('pk.json','w'),ensure_ascii=False)
