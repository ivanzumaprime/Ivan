# Transcription mot a mot (FR) : python3 tools/transcribe.py <video.mp4> [small|medium]
# Sortie : <video.mp4>.words.json
import sys,json
from faster_whisper import WhisperModel
m=WhisperModel(sys.argv[2] if len(sys.argv)>2 else "small",device="cpu",compute_type="int8")
import subprocess,numpy as np
raw=subprocess.run(["ffmpeg","-v","error","-i",sys.argv[1],"-ac","1","-ar","16000","-f","s16le","-"],capture_output=True).stdout
aud=np.frombuffer(raw,np.int16).astype(np.float32)/32768
segs,_=m.transcribe(aud,language="fr",word_timestamps=True,vad_filter=False)
out=[]
for s in segs:
  print(f"[{s.start:6.2f}-{s.end:6.2f}] {s.text}")
  out+= [dict(w=w.word.strip(),s=round(w.start,2),e=round(w.end,2)) for w in s.words]
json.dump(out,open(sys.argv[1]+".words.json","w"),ensure_ascii=False)
