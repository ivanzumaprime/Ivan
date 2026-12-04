#!/usr/bin/env python3
"""Vérifie que chaque caractère des sous-titres existe dans Milker.otf.
Si « Œ/œ » manque dans la police, le remplace par « OE » (règle du 2026-12-04).
Usage : python3 check_glyphs.py captions.json"""
import json,sys,os
from fontTools.ttLib import TTFont
p=sys.argv[1];font=os.path.join(os.path.dirname(os.path.abspath(__file__)),'fonts','Milker.otf')
cmap=TTFont(font).getBestCmap();d=json.load(open(p,encoding='utf-8'));miss=set();fixed=0
for g in d['groups']:
  for l in g['lines']:
    for w in l['words']:
      if ord('Œ') not in cmap and ('Œ' in w['t'] or 'œ' in w['t']):
        w['t']=w['t'].replace('Œ','OE').replace('œ','OE');fixed+=1
      miss|={c for c in w['t'] if not c.isspace() and ord(c) not in cmap}
json.dump(d,open(p,'w',encoding='utf-8'),ensure_ascii=False)
if fixed: print(f'Œ remplacé par OE dans {fixed} mot(s)')
if miss: print('CARACTÈRES ABSENTS DE LA POLICE :',' '.join(sorted(miss)));sys.exit(1)
print('OK : tous les caractères sont dans la police')
