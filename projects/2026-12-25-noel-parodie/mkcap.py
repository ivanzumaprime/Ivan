# Sous-titres style labo : chaque groupe = lignes séparées par « / », mot = idx:TEXTE[:couleur] ; options après « | »
import json
W=json.load(open('cutwords.json')); END=18.2333
G='''0:AUJOURD'HUI
2:C'EST 4:NOËL:or | scale=1.35
5:ET 6:JE / 7:SAIS 8:QUE
9:CERTAINS / 10:DE 11:MES
12:ABONNÉS
13:N'ONT 15:PAS / 16:FORCÉMENT
17:EU 18:DE / 19:CADEAUX:rouge | scale=1.2
20:DONC 21:JE / 22:VAIS 23:ESSAYER
24:DE 25:RATTRAPER / 26:ÇA
27:POUR 28:L'UN:menthe / 30:D'ENTRE 32:VOUS
33:LAISSEZ / 34:UN
35:COMMENTAIRE:cyan | scale=1.15
36:SOUS 37:LA / 38:VIDÉO
39:ET 40:JE / 41:CHOISIRAI
42:UNE 43:PERSONNE:or | scale=1.2
44:POUR 45:LUI / 46:FAIRE
47:UNE 48:PARODIE:magenta
49:PERSONNALISÉE:magenta
50:BON
51:C'EST 53:PAS / 54:UNE
55:PLAY:bleuciel 56:5:bleuciel | scale=1.25
57:OU 58:UN / 59:IPHONE:magenta
61:MAIS 62:COMME / 63:VOUS 64:ME
65:DEMANDEZ / 66:SOUVENT
67:DE 68:FAIRE / 69:DES 70:PARODIES:magenta
71:JE 72:PENSE / 73:QUE 74:ÇA
75:PEUT 76:FAIRE / 77:PLAISIR:menthe
78:À 79:CERTAINS
80:ALORS
81:N'HÉSITEZ / 83:PAS
84:TENTEZ:or / 85:VOTRE:or 86:CHANCE:or | punch'''.split('\n')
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
