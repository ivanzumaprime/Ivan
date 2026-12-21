# Sous-titres style labo : chaque groupe = lignes séparées par « / », mot = idx:TEXTE[:couleur] ; options après « | »
import json
W=json.load(open('cutwords.json')); END=23.5666
G='''0:J'VOUS 2:DISAIS / 3:QUE 4:LA
5:DNCG:cyan | scale=1.25
7:VEUT 8:PAS / 9:QU'ON 11:SOIT
12:CHAMPIONS:or / 13:DE 14:FRANCE:or
15:MAIS / 16:VISIBLEMENT
17:L'UEFA:cyan / 19:VEUT 20:PAS
21:NON 22:PLUS / 23:QU'ON 25:GAGNE
26:L'EUROPA:cyan / 28:LEAGUE:cyan
29:ILS 30:VIENNENT / 31:DE 32:NOUS
33:PRIVER:rouge / 34:DE 35:NOS
36:SUPPORTERS | scale=1.2
37:JUSQU'À 39:LA / 40:FIN 41:DE 43:SAISON
44:MÊME 45:AU / 46:VÉLODROME:cyan
47:ON 48:VA / 49:DEVOIR
50:JOUER 51:À / 52:HUIS:rouge 53:CLOS:rouge | punch
54:ET / 55:MAINTENANT
56:ON 57:RISQUE / 58:CARRÉMENT
59:DE 60:NOUS / 61:RETIRER:rouge
62:NOTRE / 63:VICTOIRE:menthe
64:CONTRE / 65:LEVSKI:bleuciel 66:SOFIA:bleuciel
67:C'EST 69:QUOI 70:LA / 71:PROCHAINE
72:ÉTAPE_?
74:VOUS 75:ALLEZ / 76:NOUS
77:INTERDIRE:rouge / 78:DE 79:JOUER
80:AU 81:FOOT_? | punch
83:J'VAIS 85:VRAIMENT / 86:SERRER:magenta
87:BIZARREMENT:violet
88:ILS 89:NE / 90:METTRAIENT
91:JAMAIS 92:AUTANT
93:DE 94:BÂTONS / 95:DANS 96:LES 97:ROUES
98:AU 99:PSG:bleuciel | scale=1.3
100:C'EST 102:QU'AVEC / 104:NOUS:magenta | punch
105:QUE 106:C'EST / 108:COMME 109:ÇA'''.split('\n')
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
