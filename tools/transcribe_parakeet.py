# Transcription FR mot à mot avec Parakeet TDT v3 (sherpa-onnx), par fenêtres de ~25 s
# usage: python3 asr.py audio16k.wav modeldir out.json
import sys, json, wave, numpy as np, sherpa_onnx
wav, md, out = sys.argv[1:4]
rec = sherpa_onnx.OfflineRecognizer.from_transducer(
    encoder=f"{md}/encoder.int8.onnx", decoder=f"{md}/decoder.int8.onnx",
    joiner=f"{md}/joiner.int8.onnx", tokens=f"{md}/tokens.txt",
    model_type="nemo_transducer", num_threads=2)
w = wave.open(wav); sr = w.getframerate()
a = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
# découpe sur silences pour ne pas couper un mot
fr = int(0.02 * sr); e = np.array([np.sqrt(np.mean(a[i:i+fr]**2)) for i in range(0, len(a)-fr, fr)])
cuts = [0]; i = 0; N = len(e)
while True:
    tgt = cuts[-1] + int(20 / 0.02)
    if tgt >= N: break
    win = range(tgt, min(N, tgt + int(8 / 0.02)))
    j = min(win, key=lambda k: e[k]); cuts.append(j)
cuts.append(N)
words = []
for s, t in zip(cuts, cuts[1:]):
    st = rec.create_stream(); st.accept_waveform(sr, a[s*fr:t*fr]); rec.decode_stream(st)
    r = st.result; off = s * 0.02
    cur = None
    for tok, ts in zip(r.tokens, r.timestamps):
        if tok.startswith("▁") or tok.startswith(" ") or cur is None:
            if cur: words.append(cur)
            cur = dict(w=tok.lstrip("▁ "), s=round(off + ts, 2), e=round(off + ts + 0.08, 2))
        else:
            cur["w"] += tok; cur["e"] = round(off + ts + 0.08, 2)
    if cur: words.append(cur)
    print(f"[{s*0.02:6.1f}-{t*0.02:6.1f}] {r.text}")
for k in range(len(words) - 1):
    words[k]["e"] = round(min(words[k+1]["s"], max(words[k]["e"], words[k]["s"] + 0.12)), 2)
json.dump([x for x in words if x["w"]], open(out, "w"), ensure_ascii=False)
