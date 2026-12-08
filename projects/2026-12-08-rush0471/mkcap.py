# Sous-titres style labo : chaque groupe = lignes séparées par « / », mot = idx:TEXTE[:couleur] ; options après « | »
import json
W=json.load(open('cutwords.json')); END=52.03
G='''0:LE 1:PSG:bleuciel / 2:VA 3:PERDRE:rouge
4:CONTRE / 5:ASTON:cyan 6:VILLA:cyan
7:POUR 8:4:vert 9:RAISONS:vert
10:ET 11:LA 12:DERNIÈRE
13:DEVRAIT 14:VRAIMENT / 15:INQUIÉTER
16:LES 17:PARISIENS:bleuciel
18:RAISON / 19:NUMÉRO:vert 20:1:vert | scale=1.2
21:ASTON:cyan 22:VILLA:cyan
23:A 24:REMPORTÉ
25:5:vert 26:DE 27:SES / 28:6:vert 29:MATCHS
30:À 31:DOMICILE
32:CONTRE 33:DES 34:CLUBS / 35:FRANÇAIS
36:EN 37:COUPE:cyan / 38:D'EUROPE:cyan
39:VISIBLEMENT
40:LES 41:ANGLAIS / 42:AIMENT 43:BIEN
44:TAPER:magenta / 45:LES 46:CLUBS
47:DE 48:LIGUE:cyan 49:1:cyan
50:ET 51:PARIS:bleuciel / 52:NE 53:FAIT 54:PAS
55:EXCEPTION
56:NUMÉRO:vert 57:2:vert | scale=1.2
58:LA 59:DERNIÈRE 60:FOIS
61:QUE 62:LE 63:PSG:bleuciel
64:S'EST 65:DÉPLACÉ / 66:AU 67:VILLA:cyan 68:PARK:cyan
69:ILS 70:ONT 71:PERDU:rouge
72:3-2:vert | scale=1.3
73:ET 74:HEUREUSEMENT / 75:POUR 76:EUX
77:QU'ILS 78:AVAIENT / 79:GAGNÉ
80:LE 81:MATCH 82:ALLER
83:SINON 84:LEUR / 85:AVENTURE
86:EN 87:LIGUE:cyan / 88:DES:cyan 89:CHAMPIONS:cyan
90:SE 91:SERAIT / 92:ARRÊTÉE 93:LÀ
94:NUMÉRO:vert 95:3:vert | scale=1.2
96:LA 97:REVANCHE / 98:D'UNAI:jaune 100:EMERY:jaune | punch
101:LE 102:MEC / 103:RETROUVE
104:SON 105:ANCIEN 106:CLUB
107:ET 108:L'ENTRAÎNEUR
109:QUI 110:LUI 111:A / 112:INFLIGÉ
113:LA / 114:REMONTADA:magenta | punch
115:EN 116:2017:vert
117:ET 118:FIGUREZ-VOUS
119:QU'EMERY:jaune / 120:A 121:REMPORTÉ
122:SES 123:TROIS:vert / 124:DERNIÈRES
125:CONFRONTATIONS / 126:À 127:DOMICILE
128:CONTRE / 129:LUIS:jaune 130:ENRIQUE:jaune
131:ET 132:NUMÉRO:vert 133:4:vert | scale=1.2
134:ASTON:cyan 135:VILLA:cyan / 136:N'A 137:PERDU
138:AUCUN 139:DE 140:SES / 141:15:vert 142:MATCHS:vert
143:EUROPÉENS / 144:À 145:DOMICILE
146:14:vert 147:VICTOIRES:vert
148:ET 149:UN 150:SEUL / 151:MATCH 152:NUL
153:LES 154:PLUS 155:GROS / 156:CLUBS 157:ANGLAIS
158:GALÈRENT 159:DÉJÀ
160:À 161:GAGNER / 162:DANS 163:CE 164:STADE
166:ET 167:VOUS 168:PENSEZ
169:QUE 170:C'EST 171:PARIS:bleuciel
172:QUI 173:VA 174:METTRE / 175:FIN
176:À 177:CETTE 178:SÉRIE
180:REDESCENDEZ:violet / 181:SUR 182:TERRE | punch
183:LES 184:PARISIENS:bleuciel'''.split('\n')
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
