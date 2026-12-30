import sys;sys.path.insert(0,'../../tools');from calques_lib import *
# 1. câlin : image centrée, Mourinho + joueur détourés
k=dict(s=1.0,x0=58,y0=5,y1=1500);im=load('a/calin.jpg',**k);a=alpha('/tmp/mt_calin.png',**k);h=im.shape[0];T=(H-h)//2
pl=poly(im.shape,[(300,420),(440,330),(455,150),(520,70),(700,55),(785,130),(800,300),(1000,380),(1060,560),(1110,800),(1110,930),(1155,1060),(1118,1130),(1120,1330),(1112,1500),(225,1500),(215,1440),(230,1350),(130,1365),(80,1200),(110,1120),(210,860),(215,850),(260,650),(270,560),(300,470)],lambda p:(p[0]-58,p[1]-5))
hd=poly(im.shape,[(300,1250),(960,1180),(975,1500),(250,1500),(240,1420)],lambda p:(p[0]-58,p[1]-5));a=solid(np.maximum(mul(a,pl),hd),31,120)
save('a/k_fond.jpg',ext(plate(im,a),T,'row','row',dark=(1,.3),dtop=(1,.6),lisse=301));save('a/k_duo.png',ext(im,T,dark=(1,.3),lisse=301),ext(a,T))
# 2. banc : Mourinho séparé
s=1080/941;k=dict(s=s);im=load('a/banc.png',**k);a=alpha('/tmp/mt_banc.png',**k)
pl=poly(im.shape,[(298,290),(360,290),(420,368),(520,415),(598,345),(604,180),(640,128),(760,128),(802,180),(800,330),(885,440),(885,1080),(836,1090),(846,1500),(838,1580),(700,1580),(700,1538),(512,1538),(512,1478),(610,1440),(584,1072),(543,1066),(550,588),(455,592),(326,478),(332,436),(316,396),(298,345)],lambda p:(p[0]*s,p[1]*s))
a=solid(mul(a,pl),15,120);save('a/b_mou.png',ext(im,0),ext(a,0))
# fond sans Mourinho : la tribune, le bord et la pelouse voisins sont recopiés, puis raccordés
P=plate(im,a,25).astype('float32');save('a/b_fond.jpg',ext(P,0))
# 3. duo Pitarch / Bellingham
im=load('a/duo.png',**k);a=alpha('/tmp/mt_duo.png',**k);n,l,st,_=cv2.connectedComponentsWithStats((a>70).astype('uint8'))
xs=np.arange(W)[None].repeat(im.shape[0],0);yy=np.arange(im.shape[0])[:,None].repeat(W,1)/s;X=xs/s
left=(X<455)|((X<530)&(yy>800)&(yy<1010))|((X<440))
pa=solid(np.where(left,a,0).astype('uint8'),9,120);be=solid(np.where(~left,a,0).astype('uint8'),9,120)
save('a/d_fond.jpg',ext(plate(im,np.maximum(pa,be),17),0));save('a/d_pit.png',ext(im,0),ext(pa,0));save('a/d_bel.png',ext(im,0),ext(be,0))
# 4. Racing : l'image est descendue pour que THIAGO PITARCH passe sous les sous-titres
s=1080/896;k=dict(s=s,y0=0,y1=1086);im=load('a/racing.jpg',**k);a=solid(alpha('/tmp/mt_racing.png',**k),15,120);T=334
save('a/r_fond.jpg',ext(plate(im,a,25),T,'row','row',dark=(1,.6)));save('a/r_joueur.png',ext(im,T,dark=(1,.6)),ext(a,T))
planche(['a/k_fond.jpg','a/k_duo.png','a/b_fond.jpg','a/b_mou.png','a/d_fond.jpg','a/d_pit.png','a/d_bel.png','a/r_fond.jpg','a/r_joueur.png'],'/tmp/l1.jpg',h=640)
