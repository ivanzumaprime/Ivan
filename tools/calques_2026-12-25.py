import numpy as np,cv2
R='/home/claude/ivan/projects/2026-12-25-'
al=lambda n:cv2.imread(f'/tmp/mt_{n}_isn.png',-1)[...,3]
def poly(sh,pts,blur=3):
  m=np.zeros(sh[:2],'uint8');cv2.fillPoly(m,[np.array(pts,np.int32)],255,cv2.LINE_AA);return cv2.GaussianBlur(m,(blur,blur),0) if blur else m
mul=lambda a,b:(a.astype('uint16')*b//255).astype('uint8')
def er(a,n=1):return cv2.GaussianBlur(cv2.erode(a,np.ones((3,3)),iterations=n),(3,3),0)
W=lambda p,i:cv2.imwrite(R+p,i,[1,95] if p.endswith('jpg') else [])
def plate(im,a,d=31,s=.5):  # fond net sans le personnage : on comble sa silhouette (élargie) avec le décor voisin
  h,w=im.shape[:2];z=(int(w*s),int(h*s));m=cv2.dilate((a>12).astype('uint8'),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(d,d)))
  v=cv2.inpaint(cv2.resize(im,z,interpolation=cv2.INTER_AREA),(cv2.resize(m*255,z)>0).astype('uint8'),7,cv2.INPAINT_TELEA);v=cv2.resize(v,(w,h),interpolation=cv2.INTER_CUBIC)
  k=cv2.GaussianBlur((m*255).astype('float32'),(5,5),0)[...,None]/255;return (im*(1-k)+v*k).clip(0,255).astype('uint8')
# --- Diomandé PSG
im=cv2.imread(R+'diomande/a/diomande_psg.jpg');a=al('diomande_psg')
keep=255-poly(a.shape,[(0,0),(545,0),(545,335),(470,385),(420,470),(396,560),(396,640),(0,640)]);
keep[:,:368]=0;W('diomande/a/d_psg.png',np.dstack([im,er(mul(a,keep),1)]))
b=cv2.resize(plate(im,mul(a,keep))[22:],(1080,round((im.shape[0]-22)*1080/1179)),interpolation=cv2.INTER_AREA);top=160;n=1920-top-b.shape[0]
o=np.zeros((1920,1080,3),'float32');o[top:top+b.shape[0]]=b;o[:top]=cv2.GaussianBlur(b[2:12].mean(0)[None].astype('float32'),(9,1),0)
g=cv2.resize(cv2.GaussianBlur(b[-14:-2],(61,1),0),(1080,n)).astype('float32');o[-n:]=g*np.linspace(1,.3,n)[:,None,None];rng=np.random.default_rng(1);o[-n:]+=cv2.GaussianBlur(rng.normal(0,9,(n,1080)).astype('float32'),(3,3),0)[...,None]
W('diomande/a/bg_psg.jpg',o.clip(0,255).astype('uint8'))
# --- Retournée
im=cv2.imread(R+'bale-retraite/a/retournee.jpg')[4:];a=al('retournee')[4:];h,w=im.shape[:2]
bm=np.zeros((h,w),'uint8');cv2.circle(bm,(359,573),46,255,-1,cv2.LINE_AA);W('bale-retraite/a/ballon.png',np.dstack([im,bm])[519:627,305:413])
nb=cv2.inpaint(im,cv2.dilate((bm>0).astype('uint8'),np.ones((9,9)))*(a[:]*0+1),5,cv2.INPAINT_TELEA)
foot=poly(a.shape,[(262,520),(316,520),(316,600),(330,640),(262,660)],0);nb=np.where((foot>0)[...,None],im,nb)
ROB=poly(a.shape,[(60,1420),(60,1180),(215,1000),(230,840),(250,740),(360,740),(500,900),(560,980),(540,1060),(505,1080),(505,1420)])
rob=ROB;hd=cv2.dilate((mul(a,rob)>20).astype('uint8'),np.ones((21,21)));hd[930:]=0;hf=cv2.GaussianBlur((hd*255).astype('float32'),(9,9),0)[...,None]/255;nb_=nb.copy();nb=(nb_*(1-hf)+np.roll(im,420,0)*hf).astype('uint8');h2=cv2.dilate((mul(a,rob)>20).astype('uint8'),np.ones((25,25)));h2[:915]=0;ip=cv2.resize(cv2.inpaint(cv2.resize(nb,(w//2,h//2)),cv2.resize(h2,(w//2,h//2),interpolation=0),6,cv2.INPAINT_TELEA),(w,h));gn=cv2.GaussianBlur(np.random.default_rng(2).normal(0,16,(h,w)).astype('float32'),(3,3),0);gn[:1185]*=.25;hf=cv2.GaussianBlur((h2*255).astype('float32'),(7,7),0)[...,None]/255;nb=(nb*(1-hf)+(ip+gn[...,None])*hf).clip(0,255).astype('uint8')
W('bale-retraite/a/rob.png',np.dstack([im,er(mul(a,rob))]))
bal=poly(a.shape,[(262,520),(312,520),(318,590),(400,640),(620,720),(730,640),(750,560),(920,560),(925,650),(900,800),(945,820),(940,890),(880,890),(700,925),(580,900),(520,850),(430,760),(262,660)])
bal=mul(bal,255-bm);W('bale-retraite/a/bale.png',np.dstack([np.where((bm>0)[...,None],nb,im),er(mul(a,bal))]))
nb=plate(nb,mul(a,bal),27)
T,B=330,1920-330-h
up=np.roll(im[20:20+T],430,1).astype('float32')*np.linspace(.12,.95,T)[:,None,None]
f=60;patch=im[1330:1440,520:820].astype('float32');gr=np.zeros((B+f,w+300,3),'float32');wt=np.zeros((B+f,w+300,1),'float32')
ww=(np.minimum(np.linspace(0,8,110),np.linspace(8,0,110)).clip(.02,1)[:,None]*np.minimum(np.linspace(0,8,300),np.linspace(8,0,300)).clip(.02,1)[None])[...,None].astype('float32')
rng=np.random.default_rng(3)
for y in range(-20,B+f,55):
  for x in range(-int(rng.integers(0,200)),w+300,150):
    p=patch[:, ::int(rng.choice([1,-1]))]
    y0,x0=max(y,0),max(x,0);y1,x1=min(y+110,B+f),min(x+300,w+300)
    if y1<=y0 or x1<=x0:continue
    gr[y0:y1,x0:x1]+=(p*ww)[y0-y:y1-y,x0-x:x1-x];wt[y0:y1,x0:x1]+=ww[y0-y:y1-y,x0-x:x1-x]
gr=(gr/wt)[:,:w];gr*=np.linspace(1,.45,B+f)[:,None,None]
O=np.vstack([up,nb.astype('float32'),gr[f:]]);k=np.linspace(0,1,f)[:,None,None];O[T+h-f:T+h]=O[T+h-f:T+h]*(1-k)+gr[:f]*k
ramp=40;q=np.linspace(0,1,ramp)[:,None,None];src=np.roll(im[20+T:20+T+ramp],430,1);O[T:T+ramp]=O[T:T+ramp]*q+src*.95*(1-q)
W('bale-retraite/a/bg_ret.jpg',O.clip(0,255).astype('uint8'));print('ret',O.shape)
# --- BBC
im=cv2.imread(R+'bale-retraite/a/bbc.jpg')[4:];a=al('bbc')[4:];h,w=im.shape[:2]
cr=poly(a.shape,[(500,386),(690,386),(690,620),(835,690),(852,880),(832,1026),(796,1050),(812,1200),(880,1390),(735,1390),(700,1190),(640,1106),(560,1180),(545,1469),(440,1469),(470,1190),(466,1062),(398,930),(386,730),(500,650)])
cc=mul(a,cr);xx=np.arange(w)[None].repeat(h,0);rest=mul(a,255-cr)
for n,m in [('p_cris',cc),('p_benz',np.where(xx<520,rest,0).astype('uint8')),('p_bale',np.where(xx>=520,rest,0).astype('uint8'))]: W(f'bale-retraite/a/{n}.png',np.dstack([im,m]))
s=1080/w;b=cv2.resize(im,(1080,round(h*s)),interpolation=cv2.INTER_AREA).astype('float32');T=230;B=1920-T-b.shape[0]
e0=cv2.GaussianBlur(b[:10].mean(0)[None],(201,1),0);e1=cv2.GaussianBlur(b[-12:].mean(0)[None],(301,1),0);print('bords',e0.mean(),e1.mean())
F=np.vstack([e0.repeat(T,0),b,e1.repeat(B,0)]);W('bale-retraite/a/bg_bbc.jpg',F.clip(0,255).astype('uint8'))
m=cv2.dilate(cv2.resize(a,(1080,b.shape[0])),np.ones((61,61)));sm=cv2.resize(b,None,fx=.125,fy=.125).clip(0,255).astype('uint8');v=cv2.inpaint(sm,(cv2.resize(m,(sm.shape[1],sm.shape[0]))>8).astype('uint8'),5,cv2.INPAINT_TELEA);v=cv2.resize(cv2.GaussianBlur(v,(41,41),0),(1080,b.shape[0]),interpolation=cv2.INTER_CUBIC)
F=np.vstack([e0.repeat(T,0),v,e1.repeat(B,0)]);W('bale-retraite/a/bg_bbc0.jpg',cv2.GaussianBlur(F.astype('float32'),(81,81),0).clip(0,255).astype('uint8'))
# --- Vini Arsenal
im=cv2.imread(R+'vini-arsenal/a/vini_arsenal.jpg');a=al('vini_arsenal');h,w=im.shape[:2]
def tile(n,x0,y0,x1,y1,r):
  m=np.zeros((h,w),'uint8');cv2.rectangle(m,(x0+r,y0),(x1-r,y1),255,-1);cv2.rectangle(m,(x0,y0+r),(x1,y1-r),255,-1)
  for cx in (x0+r,x1-r):
    for cy in (y0+r,y1-r):cv2.circle(m,(cx,cy),r,255,-1,cv2.LINE_AA)
  W(f'vini-arsenal/a/{n}.png',np.dstack([im,cv2.GaussianBlur(m,(3,3),0)])[y0-4:y1+5,x0-4:x1+5]);return m
hole=tile('t_real',248,986,515,1254,44)|tile('t_ars',725,986,992,1254,44)
lum=im.max(2);ar=np.zeros((h,w),'uint8');ar[1070:1165,585:675]=np.clip((lum[1070:1165,585:675].astype(int)-215)*8,0,255);W('vini-arsenal/a/t_fl.png',np.dstack([im*0+255,ar])[1066:1168,580:680]);hole|=ar
nm=np.zeros((h,w),'uint8');nm[1262:1380,365:885]=np.clip((lum[1262:1380,365:885].astype(int)-40)*2,0,255);W('vini-arsenal/a/t_nom.png',np.dstack([im,nm])[1262:1380,365:885]);hole|=nm
base=im.astype('float32');hh=cv2.dilate((hole>0).astype('uint8'),np.ones((27,27)));sm=cv2.resize(im,None,fx=.25,fy=.25);v=cv2.inpaint(sm,cv2.resize(hh,(sm.shape[1],sm.shape[0]),interpolation=0),7,cv2.INPAINT_TELEA);v=cv2.resize(cv2.GaussianBlur(v,(9,9),0),(w,h),interpolation=cv2.INTER_CUBIC)
hs=cv2.GaussianBlur((hh*255).astype('float32'),(31,31),0)[...,None]/255;base=np.where(hh[...,None]>0,v,base)
fd=np.interp(np.arange(h),[960,1180],[1,0])[:,None,None];base=base*fd
k=255-poly(a.shape,[(0,0),(428,0),(432,220),(480,330),(500,430),(380,500),(270,570),(0,640)])
k=mul(k,255-poly(a.shape,[(716,0),(1179,0),(1179,570),(960,560),(860,480),(738,425),(715,330)]))
A=mul(a,k);A[985:]=0
A=np.vstack([A,np.zeros((520,w),'uint8')]);low=np.interp(np.arange(h+520),[850,985],[1,0])[:,None]
# bas du corps : même silhouette que l'affiche d'origine, fondue dans le noir (une seule fois, dans la découpe)
src=np.vstack([base,np.zeros((520,w,3),'float32')])
W('vini-arsenal/a/v_ars.png',np.dstack([src.clip(0,255).astype('uint8'),(er(A)*low).astype('uint8')]))
bg=plate(im,mul(a,k)).astype('float32');fb=np.interp(np.arange(h),[800,1010],[1,0])[:,None,None]
W('vini-arsenal/a/bg_ars.jpg',np.vstack([bg*fb,np.zeros((520,w,3),'float32')]).clip(0,255).astype('uint8'))
# --- Vini 2032
im=cv2.imread(R+'vini-arsenal/a/vini_2032.jpg');a=al('vini_2032');h,w=im.shape[:2];E=680
j=poly(a.shape,[(700,505),(950,485),(1085,520),(1095,600),(1150,900),(1112,945),(1112,1304),(545,1304),(545,960),(500,960),(400,890),(450,700),(490,600),(560,545)])
ep=poly(a.shape,[(480,385),(600,434),(662,466),(700,508),(560,560),(480,480)]);ma=poly(a.shape,[(1085,515),(1110,488),(1179,500),(1179,925),(1138,952),(1108,900)])
A=np.maximum(np.maximum(np.where(a>200,255,a),j),np.maximum(ep,ma))
def ext(x,blur):
  x=x.astype('float32');z=x[-14:-4].mean(0)[None].repeat(E+4,0);x=np.concatenate([x[:-4],z],0)
  if blur:
    v=cv2.GaussianBlur(x,(61,1),0);k=np.interp(np.arange(h+E),[h-4,h+160],[0,1])[:,None,None];x=x*(1-k)+v*k
  return x
fade=np.interp(np.arange(h+E),[1130,1300,1500,1760],[1,.72,.30,.08])[:,None,None]
W('vini-arsenal/a/bg_32.jpg',(ext(plate(im,A,35),True)*fade).clip(0,255).astype('uint8'))
AA=ext(np.dstack([A]*3),False)[...,0].clip(0,255).astype('uint8');W('vini-arsenal/a/v_32.png',np.dstack([(ext(im,True)*fade).clip(0,255).astype('uint8'),er(AA)]))
