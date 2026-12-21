# Sous-titres style labo : chaque groupe = lignes séparées par « / », mot = idx:TEXTE[:couleur] ; options après « | »
import json
W=json.load(open('cutwords.json')); END=32.6334
G='''0:MAIS 1:IL / 2:VEUT 3:QUOI
4:CE 5:BARCELONAIS_?:bleuciel
7:C'EST 9:DINGUE:magenta
11:MÊME 12:LES / 13:JOUEURS
14:PROFESSIONNELS / 15:SONT 16:DEVENUS
17:DES 18:HATERS:rouge / 19:DE 20:MBAPPÉ:jaune | punch
22:HIER
23:CASADÓ:jaune / 24:A 25:OSÉ
26:PROVOQUER:rouge / 27:KYLIAN:jaune
28:EN 29:LUI 30:DISANT / 31:QU'IL 33:AVAIT
34:AUTANT 35:DE / 36:BALLONS:or 37:D'OR:or | scale=1.25
39:QUE 40:LUI
41:QU'EST-CE 44:QU'IL / 46:VEUT 47:LUI
48:MISKINE:violet
51:LE 52:MEC / 53:IL 54:EST
55:TELLEMENT / 56:GUEZ:violet | punch
57:QUE 58:MÊME / 59:LE 60:BARÇA:bleuciel
61:S'EST 63:DÉBARRASSÉ / 64:DE 65:LUI
66:C'EST 68:TROP / 69:CES 70:JOUEURS
71:QUI 72:CHERCHENT / 73:À 74:FAIRE
75:DU 76:BUZZ:magenta
77:EN 78:S'ATTAQUANT / 80:AUX 81:MEILLEURS:menthe
82:N'OUBLIEZ 84:PAS / 85:QUE 86:LORSQUE
87:CRISTIANO:jaune / 88:RONALDO:jaune
89:A 90:FÊTÉ / 91:SES 92:28:vert 93:ANS:vert
94:IL 95:N'AVAIT / 97:QU'UN 99:SEUL
100:BALLON:or 101:D'OR:or
103:ET 104:UNE 105:SEULE / 106:LIGUE:cyan 107:DES:cyan 108:CHAMPIONS:cyan
109:ET 110:REGARDEZ / 111:AUJOURD'HUI
113:IL 114:EN 115:A / 116:5:vert 117:DE 118:CHAQUE | punch
119:VOUS / 120:ENTERREZ:rouge
121:MBAPPÉ:jaune
122:BEAUCOUP / 123:TROP 124:TÔT:magenta | scale=1.3
125:LE 126:JOUR 127:OÙ / 128:KYLIAN:jaune
129:AURA 130:AUTANT / 131:DE 132:BO:or
133:ET 134:DE / 135:C1:cyan
136:QUE 137:CR7:jaune
139:J'AIMERAIS / 141:BIEN 142:VOIR
143:CASADÓ:jaune
144:RESSORTIR / 145:LA 146:MÊME 147:VANNE:violet | punch'''.split('\n')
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
