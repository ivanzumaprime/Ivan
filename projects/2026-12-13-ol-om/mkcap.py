# Sous-titres style labo : chaque groupe = lignes séparées par « / », mot = idx:TEXTE[:couleur] ; options après « | »
# Code couleur : OL = bleuciel (adversaire), OM = cyan, joueurs/coach = jaune, score = vert
import json
W=json.load(open('cutwords.json')); END=29.7
G='''0:CE 1:SOIR / 2:L'OL:bleuciel
3:VA 4:SE 5:FAIRE / 6:HUMILIER:magenta | punch
7:PAR 8:DEUX / 9:ANCIENS 10:LYONNAIS:bleuciel
11:LE 12:PREMIER
13:C'EST / 14:BERNARD:jaune
15:GÉNÉSIO:jaune | scale=1.25
16:NÉ 17:À 18:LYON:bleuciel
19:ET 20:ANCIEN 21:COACH
22:DE 23:L'OLYMPIQUE:bleuciel / 24:LYONNAIS:bleuciel
25:MAIS 26:IL 27:S'EST / 28:RENDU 29:COMPTE
30:QUE 31:L'OM:cyan
32:ÉTAIT 33:UNE 34:BIEN / 35:MEILLEURE:menthe
36:OPTION
37:ET 38:SON / 39:TRAVAIL 40:PROUVE
41:QU'AUJOURD'HUI
42:C'EST 43:UN / 44:VRAI 45:MARSEILLAIS:menthe | scale=1.2
46:ET 47:LE / 48:DEUXIÈME
49:C'EST / 50:AMINE:jaune 50:GOUIRI:jaune | punch
51:VOUS 52:L'AVEZ / 53:FORMÉ
54:POUR 55:QU'IL / 56:VIENNE 57:VOUS
58:TRAUMATISER:violet | scale=1.25
59:AVEC 60:LE / 61:MAILLOT 62:DE 63:L'OM:cyan
64:ET 65:ÇA 66:FAIT / 67:VRAIMENT 68:PLAISIR:menthe
69:J'ANNONCE 70:UN / 71:3-0:vert | punch
72:POUR 73:L'OM:cyan
74:AVEC 75:UN / 76:DOUBLÉ
77:DE 78:GOUIRI:jaune
79:ET 80:UN 81:BUT / 82:D'AMINE:jaune 82:HARIT:jaune
83:Y'A 84:QU'UN / 85:SEUL
86:OLYMPIQUE:cyan
87:ET 88:IL 89:EST / 90:MARSEILLAIS:cyan | scale=1.25
91:ALLEZ 92:L'OM:cyan | punch'''.split('\n')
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
