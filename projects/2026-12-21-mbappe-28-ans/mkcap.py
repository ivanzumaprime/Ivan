# Sous-titres style labo : chaque groupe = lignes séparées par « / », mot = idx:TEXTE[:couleur] ; options après « | »
import json
W=json.load(open('cutwords.json')); END=77.0001
G='''0:C'EST 2:DINGUE:magenta
3:À 4:QUEL 5:POINT / 6:ON 7:A
8:BANALISÉ / 9:LES
10:MASTERCLASS:or | punch
11:DE 12:KYLIAN:jaune / 13:MBAPPÉ:jaune
14:TELLEMENT 15:C'EST / 17:DEVENU
18:UNE / 19:HABITUDE
20:HIER 21:IL 22:A / 23:FÊTÉ
24:SES 25:28:vert 26:ANS:vert | scale=1.3
27:EN 28:NOUS / 29:OFFRANT
30:UN 31:DOUBLÉ:vert
32:ET 33:UNE / 34:PASSE:vert 35:DÉCISIVE:vert
36:FRANCHEMENT
37:QUAND 38:JE / 39:VOIS 40:LE
41:NIVEAU / 42:QU'IL 44:PROPOSE
45:AUJOURD'HUI
47:ÇA 48:ME 49:FOUT / 50:ENCORE 51:PLUS
52:LE 53:SEUM:rouge | scale=1.3
54:DE 55:ME 56:DIRE / 57:QUE 58:LE 59:PSG:bleuciel
60:LUI 61:A / 62:GÂCHÉ:rouge
63:SEPT:vert 64:ANNÉES:vert / 65:DE 66:SA 67:CARRIÈRE
68:IMAGINEZ
69:SI 70:MBAPPÉ:jaune / 71:AVAIT 72:REJOINT
73:LE 74:REAL:cyan 75:MADRID:cyan / 76:EN 77:2017:vert
78:IL 79:AURAIT / 80:ÉVOLUÉ
81:AUX 82:CÔTÉS 83:DE / 84:CRISTIANO:jaune 85:RONALDO:jaune
86:IL 87:AURAIT / 88:APPRIS
89:DU 90:MEILLEUR / 91:JOUEUR
92:DE 93:TOUS / 94:LES 95:TEMPS
96:ET 97:IL 98:AURAIT / 99:CERTAINEMENT
100:DÉJÀ / 101:PLUSIEURS
102:LIGUES:cyan 103:DES:cyan / 104:CHAMPIONS:cyan
105:À 106:SON / 107:PALMARÈS:or
108:ÇA 109:SE 110:TROUVE / 111:AUJOURD'HUI
113:IL 114:SERAIT / 115:DÉJÀ
116:EN 117:TRAIN 118:DE / 119:COURIR
120:APRÈS 121:SON / 122:CINQUIÈME:vert
123:OU 124:SIXIÈME:vert
125:BALLON:or 126:D'OR:or | scale=1.25
128:ET 129:D'AILLEURS
131:TOUS 132:CEUX / 133:QUI 134:TRAITAIENT
135:MBAPPÉ:jaune / 136:DE 137:JOUEUR
138:ÉGOÏSTE:rouge | scale=1.3
139:OSEZ 140:PARLER / 141:MAINTENANT:magenta
142:REGARDEZ-MOI / 144:CETTE 145:ACTION
146:LE 147:MEC 148:A / 149:DÉJÀ 150:MIS
151:UN 152:DOUBLÉ:vert
153:IL 154:POUVAIT / 155:TENTER
156:D'INSCRIRE / 158:UN 159:TRIPLÉ:vert
160:LE 161:JOUR / 162:DE 163:SON
164:ANNIVERSAIRE
165:MAIS 166:NON
167:IL 168:PRÉFÈRE / 169:SERVIR
170:BELLINGHAM:jaune | scale=1.25
171:VOUS 172:VOYEZ / 173:QU'IL 175:A
176:UNE 177:BONNE / 178:MENTALITÉ:menthe
179:ET / 180:MAINTENANT
181:J'AI 183:UN / 184:PETIT 185:MESSAGE
186:POUR / 187:RAPHINHA:jaune
188:PROFITE 189:BIEN / 190:DE 191:TES
192:7:vert 193:BUTS:vert / 194:D'AVANCE
196:PARCE 197:QUE / 198:JE 199:SUIS
200:PERSUADÉ / 201:QU'À 203:LA
204:FIN 205:DE / 206:LA 207:SAISON
208:MBAPPÉ:jaune / 209:T'AURA 211:DÉPASSÉ:menthe
212:ON 213:N'EST / 215:MÊME 216:PAS
217:ENCORE 218:À / 219:LA 220:MOITIÉ
221:DU / 222:CHAMPIONNAT
223:ET 224:VOUS / 225:ENTERREZ:rouge
226:DÉJÀ / 227:KYLIAN:jaune
228:DANS 229:LA / 230:COURSE 231:AU
232:PICHICHI:or | scale=1.3
233:JE 234:CROIS / 235:QUE 236:VOUS
237:AVEZ 238:TOUJOURS / 239:PAS
240:COMPRIS / 241:DE 242:QUOI
243:IL 244:EST / 245:CAPABLE
246:MOI / 247:JE 248:SUIS
249:PERSUADÉ / 250:QU'IL 252:VA
253:NOUS 254:SORTIR / 255:UNE
256:DEUXIÈME / 257:PARTIE
258:DE 259:SAISON
260:MONSTRUEUSE:magenta | punch
261:QU'IL 262:VA / 263:CONSERVER
264:SON / 265:PICHICHI:or
266:ET 267:QU'IL / 268:NOUS 269:FERA
270:REMPORTER / 271:LA 272:LIGA:cyan
273:MALGRÉ / 274:NOTRE 275:RETARD:rouge
276:SUR / 277:BARCELONE:bleuciel
278:ÉCRIS
279:MBAPPÉ:or 280:PRIME:or | punch
281:EN / 282:COMMENTAIRE
283:SI 284:TU 285:PENSES / 286:QUE
287:KYKY:jaune / 288:VA 289:TOUT
290:RAFLER:menthe / 291:CETTE 292:SAISON
293:ET 293:ÉCRIS
294:FLOP:rouge | punch
295:SI 296:TU / 297:PENSES 298:QUE
299:KYLIAN:jaune / 300:VA
301:ENCHAÎNER / 302:SA
303:TROISIÈME:vert / 304:SAISON
305:BLANCHE:rouge / 306:DE 307:SUITE
308:À 309:MADRID:cyan'''.split('\n')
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
