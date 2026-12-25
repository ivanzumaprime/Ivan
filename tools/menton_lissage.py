#!/usr/bin/env python3
"""Après `menton_mesure.py fr` : menton lissé par prise → mentontrack.js (CHIN par image, CHINSC zoom mini par prise pour le garder au-dessus des sous-titres)."""
import json,os,numpy as np
from scipy.ndimage import gaussian_filter1d,median_filter,maximum_filter1d
R=json.load(open('/tmp/menton_'+os.path.basename(os.getcwd())+'_fr.json'));C=json.load(open('cuts.json'));n=len(R)
y=np.array([r[0] if r else np.nan for r in R]);k=np.arange(n);y=np.interp(k,k[~np.isnan(y)],y[~np.isnan(y)]);O=np.zeros(n);S=[];Y=1030
for a,b in zip(C[:-1],C[1:]):
  a,b=round(a*30),min(n,round(b*30));s=median_filter(y[a:b],5,mode='nearest');s=gaussian_filter1d(maximum_filter1d(s,9,mode='nearest'),6,mode='nearest');O[a:b]=s;S.append(round(float((1920-Y)/(1920-s.max())),4))
open('mentontrack.js','w').write(f'const CHIN={[round(float(v),1) for v in O]},CHINSC={S},CHINY={Y};');print(S)
