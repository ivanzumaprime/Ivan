"""Départage deux formulations possibles d'une phrase (probabilité des mots) et donne l'heure exacte de chaque mot du texte retenu.
Usage (dossier projet, après la coupe) : python3 ../../tools/alignement_force.py alt.json   avec alt.json = [[n° de prise, ["formulation 1","formulation 2"]], …]"""
import wave,json,sys,numpy as np
from faster_whisper import WhisperModel
from faster_whisper.tokenizer import Tokenizer
w=wave.open('cut16k.wav');a=np.frombuffer(w.readframes(w.getnframes()),np.int16).astype(np.float32)/32768;C=json.load(open('cuts.json'))
m=WhisperModel('/tmp/wm/model',device='cpu',compute_type='int8');tk=Tokenizer(m.hf_tokenizer,m.model.is_multilingual,task='transcribe',language='fr')
def ali(seg,txt):
  from faster_whisper.audio import pad_or_trim
  x=a[int(C[seg]*16000):int(C[seg+1]*16000)];f=m.feature_extractor(x);n=f.shape[-1]
  e=m.encode(pad_or_trim(f));ids=tk.encode(' '+txt);r=m.model.align(e,tk.sot_sequence,[ids],n-1,median_filter_width=7)[0]
  p=np.array(r.text_token_probs);al=np.array(r.alignments);ws,wt=tk.split_to_word_tokens(ids+[tk.eot])
  jumps=np.pad(np.diff(al[:,0]),(1,0),constant_values=1).astype(bool);jt=al[jumps,1]/50;b=np.pad(np.cumsum([len(t) for t in wt[:-1]]),(1,0))
  return float(np.mean(np.log(p+1e-9))),[(wd,round(C[seg]+float(jt[min(b[i],len(jt)-1)]),2)) for i,wd in enumerate(ws[:-1])]
if __name__=='__main__':
  for seg,L in json.load(open(sys.argv[1])):
    R=[(ali(seg,t),t) for t in L];R.sort(key=lambda r:-r[0][0])
    for (lp,ws),t in R:print(seg,round(lp,3),t)
    print('   ',' '.join(f'{w.strip()}@{s}' for w,s in R[0][0][1]))
