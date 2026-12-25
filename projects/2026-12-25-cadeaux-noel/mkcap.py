# Sous-titres style labo : chaque groupe = lignes séparées par « / », mot = idx:TEXTE[:couleur] ; options après « | »
import json
W=json.load(open('cutwords.json')); END=22.2667
G='''0:JE 1:VAIS / 2:VOUS 3:DÉVOILER
4:TOUS 5:LES / 6:CADEAUX:or | scale=1.2
7:QUE 8:J'AI 10:EUS
11:POUR 12:NOËL:or
13:ET 14:JE 15:VEUX / 16:SAVOIR
17:VOUS 18:AVEZ / 19:EU 20:QUOI:magenta | scale=1.15
21:DONC 22:DITES-LE-MOI / 24:EN 25:COMMENTAIRE:cyan
26:MOI / 27:POUR 28:COMMENCER
29:J'AI 31:EU 32:LA
33:PLAY:bleuciel 34:5:bleuciel 35:PRO:bleuciel | scale=1.2
36:AVEC
37:GTA:magenta 38:6:magenta | punch
39:UN 40:ÉCRAN
41:OLED:violet / 42:SAMSUNG:violet | scale=1.15
43:UN 44:IPHONE:magenta
45:18:magenta 46:PRO:magenta 47:MAX:magenta | scale=1.15
48:512:vert 49:GO:vert
50:ET 51:DES
52:AIRPODS:menthe 53:PRO:menthe | scale=1.15
54:JE 55:SUIS / 56:UN 57:PEU 58:DEG:rouge
59:PARCE 60:QUE
61:J'AVAIS 63:AUSSI / 64:COMMANDÉ
65:UNE / 66:APPLE:rouge 67:WATCH:rouge
68:ET 69:UNE / 70:PAIRE 71:DE
72:TN:rouge | scale=1.4
73:MAIS 74:BON
75:ON 76:PEUT 77:PAS
78:TOUT 79:AVOIR / 80:DANS 81:LA 82:VIE
83:IL 84:FAUT / 85:SAVOIR
86:SE / 87:CONTENTER
88:DU 89:MINIMUM:violet | punch
90:BREF
91:J'ESPÈRE 93:QUE
94:LE 95:PÈRE:or 96:NOËL:or | scale=1.2
97:SE / 98:RATTRAPERA
100:L'ANNÉE / 102:PROCHAINE:menthe'''.split('\n')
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
