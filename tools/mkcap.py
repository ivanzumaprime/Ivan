#!/usr/bin/env python3
"""Sous-titres style labo depuis un texte simple → captions.json.
Une ligne = un groupe :  t0 MOT MOT:couleur / t1 MOT | punch scale=1.2 end=3.2     (end : fin du groupe, sinon début du suivant)
Usage : mkcap.py sous-titres.txt DUREE"""
import sys,json
G=[];D=float(sys.argv[2])
for row in open(sys.argv[1],encoding='utf-8'):
    row=row.strip()
    if not row or row[0]=='#': continue
    body,_,opt=row.partition('|');g={'lines':[]}
    for k,ln in enumerate(body.split('/')):
        t,*ws=ln.split();L={'words':[]}
        if k==0: g['start']=float(t)
        else: L['start']=float(t)
        for w in ws:
            a,_,c=w.partition(':');d={'t':a.replace('_',' ')}
            if c:d['c']=c
            L['words'].append(d)
        g['lines'].append(L)
    for o in opt.split():
        if o=='punch':g['punch']=True
        elif o.startswith('scale='):g['scale']=float(o[6:])
        elif o.startswith('end='):g['end']=float(o[4:])
    G.append(g)
for i,g in enumerate(G):
    n=G[i+1]['start']-.02 if i+1<len(G) else D
    g['end']=round(min(g.get('end',n),n),3)
json.dump({'groups':G},open('captions.json','w'),ensure_ascii=False);print(len(G),'groupes')
