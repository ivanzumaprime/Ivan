#!/usr/bin/env python3
"""Blancs dans la VOIX SEULE (cut16k.wav, jamais la vidéo finale : la musique masque les silences). Usage, dans le dossier projet : verif_blancs.py [durée_s=0.30] [seuil_dB=-34]
Signale chaque passage sans voix (sous le seuil) ; « COUPE » = à cheval sur un changement de prise → à resserrer."""
import wave,json,sys,os,numpy as np
S=float(sys.argv[1]) if len(sys.argv)>1 else .30; SEUIL=float(sys.argv[2]) if len(sys.argv)>2 else -34 # 2e valeur : seuil de voix en dB (−44 pour un rush enregistré bas)
w=wave.open('cut16k.wav');a=np.frombuffer(w.readframes(w.getnframes()),np.int16).astype('f')/32768;C=json.load(open('cuts.json'))
d=np.array([20*np.log10(np.sqrt(np.mean(a[i:i+320]**2))+1e-6) for i in range(0,len(a)-320,160)]);q=d<SEUIL
for m in range(1): # un bruit isolé de moins de 60 ms ne compte pas comme de la voix
  k=0
  while k<len(q):
    if not q[k]:
      j=k
      while j<len(q) and not q[j]:j+=1
      if j-k<6:q[k:j]=True
      k=j
    else:k+=1
o=[];s=None
for k in range(len(q)+1):
  v=k<len(q) and q[k]
  if v and s is None:s=k
  if not v and s is not None:
    if (k-s)/100>=S:o.append((s/100,k/100,round((k-s)/100,2),'COUPE' if any(s/100-.02<=c<=k/100+.02 for c in C[1:-1]) else 'interne' if k<len(q) else 'fin'))
    s=None
print(os.path.basename(os.getcwd()),*o or ['aucun blanc'],sep='\n  ')
