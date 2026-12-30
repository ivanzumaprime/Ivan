import sys;sys.path.insert(0,'../../tools');from calques_lib import *
# 2010 / 2026 : image entière centrée (sans le liseré rouge), haut = tribune sombre, bas = podium prolongé
s=1080/1134;im=load('a/espagne.jpg',s=s,x0=round(23*s),y0=8,y1=886);h=im.shape[0];T=(H-h)//2
x=im.astype('float32');src=x[int(8):int(62),int(620*s):int(1130*s)];tile=np.concatenate([src,src[:, ::1],src],1)[:,:W]
O=ext(x,T,'row','row',dark=(1,.45),dtop=(1,.12))
# tribune du haut : morceaux nets de la même tribune, de plus en plus sombres
f=30;hh=src.shape[0];acc=np.zeros((T+f,W,3),'float32');ww=np.zeros((T+f,W,1),'float32');rng=np.random.default_rng(4)
for y in range(-10,T+f,30):
  xx=-int(rng.integers(0,300))
  while xx<W:
    win=(np.minimum(np.linspace(0,4,hh),np.linspace(4,0,hh)).clip(.02,1)[:,None]*np.minimum(np.linspace(0,6,src.shape[1]),np.linspace(6,0,src.shape[1])).clip(.02,1)[None])[...,None]
    a0,a1=max(y,0),min(y+hh,T+f);b0,b1=max(xx,0),min(xx+src.shape[1],W)
    acc[a0:a1,b0:b1]+=(src*win)[a0-y:a1-y,b0-xx:b1-xx];ww[a0:a1,b0:b1]+=win[a0-y:a1-y,b0-xx:b1-xx];xx+=src.shape[1]-90
t=acc/ww.clip(.02);t*=np.interp(np.arange(T+f),[0,T*.45,T],[.12,.45,.9])[:,None,None];k=np.linspace(0,1,f)[:,None,None];O[:T]=t[:T];O[T:T+f]=t[T:]*(1-k)+O[T:T+f]*k
B=T+h;rw=cv2.GaussianBlur(x[h-10:h-2].mean(0)[None],(401,1),0).reshape(1,W,3);N=np.array([58,28,14],'float32');yy=np.linspace(0,1,H-B)[:,None,None];q=np.minimum(1,yy*5)
sh_=x[h-10:h-2].mean(0)[None].repeat(H-B,0);low=(sh_*(1-q)+rw*q);m=np.minimum(1,yy*2.2);O[B:]=(low*(1-m)*.62+N*m)*(1-.55*yy);O[B-60:B]*=np.linspace(1,.75,60)[:,None,None]
save('a/e.jpg',O);print('haut',T,'bandeau',[round((v-8)*s+T) for v in (423,499)],'bas',T+h,'etoiles',[(round((x-23)*s),round((y-8)*s+T)) for x,y in ((491,461),(998,460),(1037,460))])
# 2030 : logo séparé, joueurs + coupe détourés
s=1080/941;im=load('a/2030.png',s=s);F=lambda p:(p[0]*s,p[1]*s);a=alpha('/tmp/mt_2030.png',s=s)
lo=im[:int(280*s)+4].max(2).astype(int);L=np.zeros(im.shape[:2],'uint8');z=poly(im.shape,[(60,40),(216,40),(216,120),(200,278),(60,278)],F,0);L[:lo.shape[0]]=np.clip((lo-85)*3,0,255);L=mul(L,z)
hl=poly(im.shape,[(74,55),(110,55),(118,90),(155,80),(186,85),(186,160),(74,162)],F,0);L=np.maximum(L,mul(cv2.morphologyEx(L,cv2.MORPH_CLOSE,np.ones((15,15))),hl))
b=cv2.inpaint(cv2.resize(im,None,fx=.25,fy=.25),(cv2.resize(cv2.dilate((L>10).astype('uint8')*255,np.ones((21,21))),(im.shape[1]//4+(im.shape[1]%4>1),im.shape[0]//4+(im.shape[0]%4>1)))>0).astype('uint8')[:cv2.resize(im,None,fx=.25,fy=.25).shape[0],:cv2.resize(im,None,fx=.25,fy=.25).shape[1]],5,cv2.INPAINT_TELEA);b=cv2.resize(b,(im.shape[1],im.shape[0]),interpolation=cv2.INTER_CUBIC)
q=cv2.GaussianBlur(cv2.dilate((L>10).astype('uint8')*255,np.ones((15,15))).astype('float32'),(9,9),0)[...,None]/255;clean=(im*(1-q)+b*q).clip(0,255).astype('uint8')
a[:int(285*s),:int(230*s)]=0;a=np.maximum(a,poly(im.shape,[(347,520),(352,468),(385,440),(540,440),(558,515),(556,540),(520,563),(450,575),(385,566),(352,548)],F));a=solid(a,11,120)
save('a/m_fond.jpg',ext(plate(clean,a,19),0));save('a/m_duo.png',ext(clean,0),ext(a,0));save('a/m_logo.png',ext(im,0),ext(L,0))
planche(['a/e.jpg','a/m_fond.jpg','a/m_duo.png','a/m_logo.png'],'/tmp/l3.jpg',h=640)
