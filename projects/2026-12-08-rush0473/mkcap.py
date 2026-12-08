# Sous-titres style labo : chaque groupe = lignes séparées par « / », mot = idx:TEXTE[:couleur] ; options après « | »
import json
W=json.load(open('cutwords.json')); END=27.73
G='''0:IMAGINE | scale=1.2
1:QUE 2:LE 3:CLUB / 4:QUE 5:TU 6:SUPPORTES
7:N'EXISTE 8:PLUS:rouge
9:TU 10:DOIS / 11:CHOISIR
12:UNE 13:NOUVELLE / 14:ÉQUIPE
15:MAIS 16:T'AS 17:PAS / 18:LE 19:DROIT
20:D'EN 21:CHOISIR / 22:UNE 23:DE 24:TON 25:PAYS
26:TU 27:CHOISIRAIS / 28:QUI:magenta | punch
29:MOI 30:PERSO / 31:JE 32:PRENDRAIS
33:LIVERPOOL:cyan | punch
34:QUITTE 35:À / 36:CHANGER 37:DE 38:CLUB
39:AUTANT 40:PRENDRE / 41:LE 42:PLUS 43:GRAND
44:CLUB 45:ANGLAIS / 46:DE 48:L'HISTOIRE:or
49:JE 50:ME / 51:SOUVIENDRAI
52:TOUJOURS 53:DE 54:LEUR / 55:REMONTADA:magenta | punch
56:CONTRE 57:BARCELONE:bleuciel / 58:EN 59:2019:vert
60:J'EN 61:AI 62:ENCORE / 63:DES 64:FRISSONS:menthe
65:EN 66:TANT 67:QUE / 68:MADRILÈNE:or
69:JE 70:M'ÉTAIS / 71:BIEN 72:RÉGALÉ:violet
73:ILS 73:SONT 74:VRAIMENT / 75:TROP 75:CHAUDS
76:LES 77:REDS:cyan | scale=1.25
78:SI 79:LE 80:REAL:cyan / 81:ET 82:L'OM:cyan
84:N'EXISTAIENT 85:PLUS:rouge
86:JE 87:LES / 88:SUPPORTERAIS
89:SANS 90:HÉSITER:menthe
91:ET 92:TOI
94:DIS-MOI 95:DANS / 96:LES 97:COMMENTAIRES
98:TU 99:CHOISIRAIS / 100:QUELLE 101:ÉQUIPE:magenta | scale=1.25'''.split('\n')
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
