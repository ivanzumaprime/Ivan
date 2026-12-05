# Coupe des silences (règle 2026-12-04 : coupes moins brutales, 0,12 s avant / 0,15 s après, pauses < 0,35 s gardées).
# Usage : python3 tools/silences.py <audio16k.wav> <words.json> '<[[i0,i1],...]>' <segs.json>
#   words.json : mots horodatés du rush (tools/transcribe_parakeet.py ou tools/transcribe.py)
#   ranges     : prises gardées, en index de mots [premier, dernier] (choisies d'après le script)
#   sortie     : [[début, fin], ...] en secondes du rush, à découper puis concaténer.
# Les fins de mots de la transcription débordent dans le silence : on coupe sur l'énergie de la voix.
import json, sys, wave, numpy as np
wav, words, ranges, out = sys.argv[1:5]
W = json.load(open(words)); RANGES = json.loads(ranges)
w = wave.open(wav); sr = w.getframerate()
a = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
hop = 0.01; n = int(hop * sr)
db = np.array([20*np.log10(np.sqrt(np.mean(a[i:i+n]**2)) + 1e-6) for i in range(0, len(a)-n, n)])
THR = -40.0      # voix nette (fin de phrase) ; plancher de la pièce ≈ -60 dB
ONSET = -52.0    # on recule le début jusqu'à ce seuil (max 0,15 s) pour garder l'attaque
MAXGAP = 0.35    # pause interne gardée si ≤ 0,35 s, supprimée au-delà (règle 2026-12-04)
PRE, POST = 0.12, 0.15   # règle 2026-12-04
segs = []
for a0, a1 in RANGES:
    lo = W[a0]['s'] - 0.2
    hi = W[a1+1]['s'] - 0.05 if a1 + 1 < len(W) else W[a1]['e'] + 1.0
    hi = min(hi, W[a1]['s'] + 1.3)
    regs = []
    for k in range(int(lo/hop), int(hi/hop)):
        if db[k] <= THR: continue
        if regs and (k - regs[-1][1]) * hop <= MAXGAP: regs[-1][1] = k
        else: regs.append([k, k])
    for s, e in regs:
        if (e - s) * hop < 0.05: continue          # clic isolé
        b = s
        while b > s - 15 and db[b-1] > ONSET: b -= 1
        segs.append([round(b*hop - PRE, 3), round((e+1)*hop + POST, 3)])
fixed = []
for s, t in segs:
    if fixed and s <= fixed[-1][1]: fixed[-1][1] = t
    else: fixed.append([s, t])
json.dump(fixed, open(out, 'w'))
print(len(fixed), 'segments, durée', round(sum(t-s for s, t in fixed), 2), 's')
