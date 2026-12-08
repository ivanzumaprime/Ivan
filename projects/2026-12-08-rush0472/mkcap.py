# Sous-titres style labo : chaque groupe = lignes séparées par « / », mot = idx:TEXTE[:couleur] ; options après « | »
import json
W=json.load(open('cutwords.json')); END=16.03
G='''0:LES 1:BARCELONAIS:bleuciel
2:J'AI 3:UN 4:MESSAGE / 5:POUR 6:VOUS
7:VOUS 8:ALLEZ / 9:VOUS 10:FAIRE
11:ÉTEINDRE:magenta | punch
12:PAR 13:MANCHESTER:cyan / 14:CITY:cyan
15:ILS 16:VONT / 17:VOUS 18:METTRE
19:UN 20:3-0:vert | scale=1.3
21:VOUS 22:ÊTES / 23:PAS 24:PRÊTS
25:POUR 26:LA 27:PERF
28:QUE 29:VA 30:LÂCHER 31:À
32:HAALAND:jaune | punch
33:IL 34:VA 35:VOUS / 36:FAIRE
37:DU 38:SALE:violet | scale=1.2
39:ET 40:VOTRE / 41:PAUVRE
42:RAPHINHA:jaune | scale=1.2
43:ON 44:VA 45:PAS / 46:LE 47:VOIR
48:DU 49:MATCH
50:COMME 51:JE / 52:L'AI 53:DÉJÀ 54:DIT
55:CONTRE 56:LES / 57:GROSSES 58:ÉQUIPES
59:IL 60:FAIT
61:RIEN:rouge / 62:DU:rouge 63:TOUT:rouge | punch'''.split('\n')
groups=[]
for row in G:
    body,_,opt=row.partition('|'); lines=[]
    for ln in body.split('/'):
        ws=[]
        for tok in ln.split():
            p=tok.split(':'); d={'t':p[1]}
            if len(p)>2: d['c']=p[2]
            ws.append((int(p[0]),d))
        lines.append(ws)
    g={'start':W[lines[0][0][0]]['s'],'lines':[]}
    for k,ws in enumerate(lines):
        L={'words':[d for _,d in ws]}
        if k: L['start']=W[ws[0][0]]['s']
        g['lines'].append(L)
    g['_last']=W[lines[-1][-1][0]]['e']
    for o in opt.split():
        if o=='punch': g['punch']=True
        elif o.startswith('scale='): g['scale']=float(o[6:])
    groups.append(g)
for i,g in enumerate(groups):
    nxt=groups[i+1]['start'] if i+1<len(groups) else END
    g['end']=round(min(nxt-0.02, g.pop('_last')+0.35) if i+1<len(groups) else END,3)
    g['start']=round(g['start'],3)
json.dump({'groups':groups},open('captions.json','w'),ensure_ascii=False)
print(len(groups),'groupes')
