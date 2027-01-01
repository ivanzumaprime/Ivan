# transcription de chaque segment du cut (mots horodatés, faster-whisper) → cutwords.json. Usage : transcrit_cut.py "phrase avec les noms propres" (modèle attendu dans /tmp/wm/model)
import wave,numpy as np,json,sys
from faster_whisper import WhisperModel
w=wave.open('cut16k.wav');a=np.frombuffer(w.readframes(w.getnframes()),np.int16).astype(np.float32)/32768
C=json.load(open('cuts.json'));m=WhisperModel('/tmp/wm/model',device='cpu',compute_type='int8')
P=sys.argv[1] if len(sys.argv)>1 else None
allw=[]
for i in range(len(C)-1):
  s,e=C[i],C[i+1]; seg=a[int(s*16000):int(e*16000)]
  segs,_=m.transcribe(seg,language='fr',word_timestamps=True,condition_on_previous_text=False,initial_prompt=P,beam_size=5)
  ws=[dict(w=x.word.strip(),s=round(s+x.start,2),e=round(s+x.end,2),seg=i) for sg in segs for x in sg.words]
  print(i,' '.join(x['w'] for x in ws),flush=True); allw+=ws
json.dump(allw,open('cutwords.json','w'),ensure_ascii=False)
for k,x in enumerate(allw): print(k,x['s'],x['w'])
