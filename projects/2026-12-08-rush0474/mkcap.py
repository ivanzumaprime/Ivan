# Sous-titres style labo : chaque groupe = lignes séparées par « / », mot = idx:TEXTE[:couleur] ; options après « | »
import json
W=json.load(open('cutwords.json')); END=27.47
G='''0:IL 1:Y 2:EN 3:A / 4:QUI 5:PENSENT
6:QUE 6:MBAPPÉ:jaune / 7:FINIRA
8:AVEC 9:PLUS / 10:DE 11:BUTS
12:EN 13:CARRIÈRE / 14:QUE
15:CRISTIANO:jaune / 16:RONALDO:jaune
18:VOUS 19:ÊTES / 20:DES 21:MALADES:magenta | punch
23:OK 24:À 25:SES / 26:27:vert 27:ANS:vert
28:MBAPPÉ:jaune / 29:AVAIT 30:DÉJÀ
31:138:vert 32:BUTS:vert / 33:DE 34:PLUS | scale=1.25
35:QUE 36:CR7:jaune / 37:AU 38:MÊME 39:ÂGE
40:MAIS 41:LE / 42:GOAT:or | scale=1.3
43:A 44:41:vert 45:ANS:vert
46:ET 47:IL / 48:MARQUE 49:ENCORE:menthe
51:ET 52:J'PENSE 54:QUE / 55:KYLIAN:jaune
56:PRENDRA 57:SA / 58:RETRAITE
59:À 60:35:vert 61:ANS:vert / 62:MAXIMUM
63:ET 64:POUR / 65:SIMPLEMENT
66:ÉGALER 67:LE / 68:NOMBRE 69:DE 70:BUTS
71:ACTUEL 72:DE / 73:RONALDO:jaune
74:IL 75:FAUDRAIT / 76:QU'IL 77:MARQUE
78:ENVIRON / 79:76:vert 80:BUTS:vert | punch
81:PAR 82:AN / 83:PENDANT 84:7:vert 85:ANS:vert
86:C'EST / 87:IMPOSSIBLE:rouge | punch
88:QU'IL 89:LE / 90:DÉPASSE
91:SACHANT 92:QUE / 93:RONALDO:jaune
94:N'A 95:MÊME 96:PAS / 97:FINI 98:SA 99:CARRIÈRE
100:ET 101:QU'IL / 102:FINIRA
103:CERTAINEMENT / 104:AVEC
105:1200:or 106:OU / 107:1300:or 108:BUTS:or | scale=1.3'''.split('\n')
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
