#!/usr/bin/env python3
"""Photos d'Ivan pour « sa seizième Ligue des champions » et « les 1000 buts » : photos entières ; le décor manquant est tissé avec des morceaux NETS de la photo (pas de flou, miroir, noir ni détourage).
Usage (dossier projet) : photos.py <Ronaldo 1000> <Real 16>  → a/ron_1000.jpg, a/real_16.jpg, a/real_decor.jpg (les deux photos sont traitées en parallèle)"""
import sys,os,cv2,numpy as np
W,H=1080,1920
def tisse(src,h,w,b=64,o=20,seed=1,tol=.12):
  """texture tissée (image quilting) : blocs de src collés avec la couture la moins visible"""
  g=np.random.default_rng(seed);src=src.astype('f');s=b-o;ny,nx=-(-h//s)+1,-(-w//s)+1;out=np.zeros((ny*s+o,nx*s+o,3),'f');sh,sw=src.shape[:2];ps=[(y,x) for y in range(0,sh-b+1,3) for x in range(0,sw-b+1,3)]
  P=np.stack([src[y:y+b,x:x+b] for y,x in ps])
  def cut(e):
    c=e.copy()
    for i in range(1,len(c)):
      p=np.pad(c[i-1],1,constant_values=1e18);c[i]+=np.minimum(np.minimum(p[:-2],p[1:-1]),p[2:])
    m=np.ones_like(e);j=int(c[-1].argmin())
    for i in range(len(c)-1,-1,-1):
      if i<len(c)-1:lo=max(0,j-1);j=lo+int(c[i][lo:j+2].argmin())
      m[i,:j]=0
    return m
  for r in range(ny):
    for q in range(nx):
      y,x=r*s,q*s;T=out[y:y+b,x:x+b];e=np.zeros(len(P))
      if q:e+=((P[:,:,:o]-T[None,:,:o])**2).sum((1,2,3))
      if r:e+=((P[:,:o]-T[None,:o])**2).sum((1,2,3))
      k=int(g.choice(np.where(e<=np.partition(e,8)[8]*(1+tol)+1)[0]));B=P[k];m=np.ones((b,b),'f')
      if q:m[:,:o]=np.minimum(m[:,:o],cut(((B[:,:o]-T[:,:o])**2).sum(2)))
      if r:m[:o]=np.minimum(m[:o],cut(((B[:o]-T[:o])**2).sum(2).T).T)
      m=cv2.GaussianBlur(m,(3,3),0)[...,None]
      if not q and not r:m[:]=1
      out[y:y+b,x:x+b]=T*(1-m)+B*m
  return out[:h,:w]
def sol(t,h,z0,z1):
  """met une texture à plat : plus grosse vers le bas (z0 → z1)"""
  z=np.linspace(z0,z1,h);v=np.cumsum(1/z);u=(np.arange(W)[None]-W/2)/z[:,None]+t.shape[1]/2;return cv2.remap(t.astype('f'),u.astype('f'),np.repeat((v-v[0])[:,None],W,1).astype('f'),cv2.INTER_CUBIC,borderMode=cv2.BORDER_REFLECT)
lisse=lambda x:x*x*(3-2*x)
cv2.setNumThreads(1);fils=os.fork()
if fils:
 # ---------- Ronaldo : plein écran, chiffres au-dessus des sous-titres ----------
 im=cv2.imread(sys.argv[1]);im=im[6:1084];k=W/im.shape[1];p=cv2.resize(im,(W,round(im.shape[0]*k)),interpolation=cv2.INTER_LANCZOS4).astype('f');h=p.shape[0];Y=160;O=np.zeros((H,W,3),'f')
 q=p[1150:1232,600:1076];q=cv2.GaussianBlur(q,(0,0),.8);q=q/cv2.GaussianBlur(q,(0,0),11)*q.mean((0,1)) # lumière aplanie : pas de taches
 g=tisse(q,420,W+40,b=44,o=16,seed=3);f=70;n=H-Y-h+f;G=sol(g,n,1,1.9);bas=p[h-70:h-4,500:].mean((0,1));G=G/G.mean((0,1))*bas;G*=np.linspace(1.0,1.15,n)[:,None,None]
 fh=12;nt=Y+fh;t=tisse(p[90:204,330:690],nt+8,W,b=52,o=18,seed=5)[:nt];L=cv2.GaussianBlur(p[3:9].mean(0)[None],(31,1),0);base=np.minimum(cv2.GaussianBlur(L,(301,1),0),30);d=np.arange(nt)[::-1][:,None,None]
 t=t/t.mean((0,1))*base*np.linspace(.6,1,nt)[:,None,None]+np.maximum(0,L-base)*(.75*np.exp(-d/9)+.25*np.exp(-d/45)) # les projecteurs coupés par le bord s'éteignent vers le haut
 O[:nt]=t;O[Y+h-f:]=G;m=np.ones(h,'f');m[:fh]=lisse(np.linspace(0,1,fh));m[-f:]=lisse(np.linspace(1,0,f));m=m[:,None,None];O[Y:Y+h]=O[Y:Y+h]*(1-m)+p*m;O*=np.interp(np.arange(H),[0,1170,1480,1700,1920],[1,1,2.5,2.7,2.3])[:,None,None] # pelouse éclairée : pas de zone noire en bas
 cv2.imwrite('a/ron_1000.jpg',O.clip(0,255).astype('uint8'),[cv2.IMWRITE_JPEG_QUALITY,95]);os.waitpid(fils,0);print('OK');sys.exit()
# ---------- Real : photo entière, et son décor (tribune + pelouse aux confettis) ----------
im=cv2.imread(sys.argv[2])[:1463];cv2.imwrite('a/real_16.jpg',im,[cv2.IMWRITE_JPEG_QUALITY,95]);im=im.astype('f')
g=tisse(im[1072:1302,0:94],700,760,b=54,o=18,seed=7);G=sol(g,920,.9,2.3);c=tisse(im[470:640,200:470],1000,W,b=70,o=22,seed=9)*.55
O=np.zeros((H,W,3),'f');O[:1000]=c;O[1000:]=G*np.linspace(.72,1.0,920)[:,None,None];cv2.imwrite('a/real_decor.jpg',O.clip(0,255).astype('uint8'),[cv2.IMWRITE_JPEG_QUALITY,94])
