# Usage (dans le dossier projet) : python regions_voix.py <modele_parakeet> <début_s> <fin_s>
# Liste les régions de voix de audio16k.wav (énergie > -40 dB) et transcrit chacune : sert à choisir les coupes (règle 2026-12-08).
# Régions de voix d'après l'énergie (seuil -40 dB, pauses < 0,30 s fusionnées), transcrites une par une
import sys,wave,numpy as np,sherpa_onnx
md=sys.argv[1]; t0=float(sys.argv[2]); t1=float(sys.argv[3])
rec=sherpa_onnx.OfflineRecognizer.from_transducer(encoder=f"{md}/encoder.int8.onnx",decoder=f"{md}/decoder.int8.onnx",joiner=f"{md}/joiner.int8.onnx",tokens=f"{md}/tokens.txt",model_type="nemo_transducer",num_threads=4)
w=wave.open('audio16k.wav');sr=w.getframerate();a=np.frombuffer(w.readframes(w.getnframes()),np.int16).astype(np.float32)/32768
hop=int(0.01*sr);db=np.array([20*np.log10(np.sqrt(np.mean(a[i:i+hop]**2))+1e-6) for i in range(0,len(a)-hop,hop)])
regs=[]
for k in range(int(t0*100),min(len(db),int(t1*100))):
    if db[k]<=-40: continue
    if regs and k-regs[-1][1]<=45: regs[-1][1]=k
    elif (db[k:k+6]>-40).all(): regs.append([k,k])   # une région commence sur une voix tenue (≥ 60 ms), pas sur un clic (règle 2026-12-21)
for s,e in regs:
    if e-s<5: continue
    S,E=s/100,(e+1)/100
    seg=a[int((S-0.1)*sr):int((E+0.1)*sr)]
    st=rec.create_stream();st.accept_waveform(sr,np.concatenate([np.zeros(sr//4,np.float32),seg,np.zeros(sr//4,np.float32)]));rec.decode_stream(st)
    print(f"{S:7.2f}-{E:7.2f} | {st.result.text}")
