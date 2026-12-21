# Sous-titres style labo : chaque groupe = lignes séparées par « / », mot = idx:TEXTE[:couleur] ; options après « | »
import json
W=json.load(open('cutwords.json')); END=22.7334
G='''0:CETTE 1:ANNÉE
2:LA 3:COUPE:cyan / 4:DE:cyan 5:FRANCE:cyan
6:ELLE 7:EST / 8:POUR 9:NOUS:menthe
11:ÇA 12:FAIT / 13:38:vert 14:ANS:vert | scale=1.3
15:QU'ON 17:L'A 19:PLUS / 20:SOULEVÉE
21:MAIS 22:CETTE / 23:FOIS-CI
25:C'EST 27:LA / 28:BONNE:menthe | punch
30:REGARDEZ / 31:LE 32:NIVEAU
33:QUE 34:PROPOSE / 35:L'OM:cyan
37:EN 38:CE / 39:MOMENT
40:HIER 41:ON 42:A / 43:ENCORE 44:MIS
45:UN 46:5-0:vert | punch
48:AVEC 49:UN / 50:DOUBLÉ:or
51:DE 52:GOUIRI:jaune | scale=1.25
53:MALGRÉ
54:TOUTES 55:LES / 56:SANCTIONS:rouge
57:QU'ON 59:NOUS / 60:INFLIGE
61:ON 62:CONTINUE / 63:D'HUMILIER:violet
65:NOS / 66:ADVERSAIRES
67:MOI 68:J'VOUS / 70:LE 71:DIS
72:EN 73:2027:vert | punch
74:ON 75:VA 76:ENFIN / 77:RAMENER
78:UN 79:TROPHÉE:or / 80:À 81:MARSEILLE:cyan
82:VOIRE / 83:PEUT-ÊTRE
85:2:vert | scale=1.35
86:ALLEZ 87:L'OM:cyan | scale=1.3'''.split('\n')
groups=[]
for row in G:
    body,_,opt=row.partition('|'); lines=[]
    for ln in body.split('/'):
        ws=[]
        for tok in ln.split():
            p=tok.split(':'); d={'t':p[1].replace('_',' ')}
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
