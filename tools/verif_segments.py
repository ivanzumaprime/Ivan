# Usage (dans le dossier projet) : python verif_segments.py <modele_parakeet>
# Transcrit chaque segment de segs.json séparément + niveau max : repère doublons et segments sans parole.
import sys,json,wave,numpy as np,sherpa_onnx
md=sys.argv[1]
rec=sherpa_onnx.OfflineRecognizer.from_transducer(encoder=f"{md}/encoder.int8.onnx",decoder=f"{md}/decoder.int8.onnx",joiner=f"{md}/joiner.int8.onnx",tokens=f"{md}/tokens.txt",model_type="nemo_transducer",num_threads=4)
w=wave.open('audio16k.wav');sr=w.getframerate();a=np.frombuffer(w.readframes(w.getnframes()),np.int16).astype(np.float32)/32768
S=json.load(open('segs.json'))
for s,e in S:
    seg=a[int(s*sr):int(e*sr)]
    st=rec.create_stream();st.accept_waveform(sr,np.concatenate([np.zeros(sr//4,np.float32),seg,np.zeros(sr//4,np.float32)]));rec.decode_stream(st)
    hop=int(0.01*sr);db=[20*np.log10(np.sqrt(np.mean(seg[i:i+hop]**2))+1e-6) for i in range(0,len(seg)-hop,hop)]
    print(f"{s:7.2f}-{e:7.2f} ({e-s:4.2f}s) max {max(db):5.1f}dB | {st.result.text}")
