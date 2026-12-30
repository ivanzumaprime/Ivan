"""Calques d'images d'Ivan en plein cadre 1080×1920 : image entière, centrée, décor net prolongé en haut et en bas (jamais de vide noir en bas, jamais de flou, jamais de miroir)."""
import numpy as np,cv2
W,H=1080,1920
def load(p,s,x0=0,y0=0,y1=None,w=W):
  im=cv2.imread(p)[:,:,:3];im=im[y0:y1];h=round(im.shape[0]*s);im=cv2.resize(im,(round(im.shape[1]*s),h),interpolation=cv2.INTER_AREA if s<1 else cv2.INTER_LANCZOS4);return im[:,x0:x0+w]
def alpha(p,s,x0=0,y0=0,y1=None,w=W):
  a=cv2.imread(p,-1)[...,3][y0:y1];return cv2.resize(a,(round(a.shape[1]*s),round(a.shape[0]*s)),interpolation=cv2.INTER_LINEAR)[:,x0:x0+w]
def poly(sh,pts,f=lambda p:p,b=3):
  m=np.zeros(sh[:2],'uint8');cv2.fillPoly(m,[np.array([f(p) for p in pts],float).astype(np.int32)],255,cv2.LINE_AA);return cv2.GaussianBlur(m,(b,b),0) if b else m
mul=lambda a,b:(a.astype('uint16')*b//255).astype('uint8')
def solid(a,close=21,th=170,big=True):
  """silhouette pleine : alpha franc, trous internes bouchés, plus grand morceau seulement"""
  a=np.where(a>th,255,a).astype('uint8')
  if big:
    n,l,st,_=cv2.connectedComponentsWithStats((a>40).astype('uint8'));k=1+st[1:,4].argmax();a=np.where(l==k,a,0).astype('uint8')
  c=cv2.morphologyEx((a>60).astype('uint8'),cv2.MORPH_CLOSE,np.ones((close,close)));a=np.maximum(a,cv2.erode(c,np.ones((9,9)))*255)
  return cv2.GaussianBlur(cv2.erode(a,np.ones((3,3))),(3,3),0)
def plate(im,a,d=19):
  h,w=im.shape[:2];z=(w//2,h//2);D=cv2.dilate((a>12).astype('uint8'),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(d,d)))
  v=cv2.inpaint(cv2.resize(im,z,interpolation=cv2.INTER_AREA),(cv2.resize(D*255,z)>0).astype('uint8'),7,cv2.INPAINT_TELEA);v=cv2.resize(v,(w,h),interpolation=cv2.INTER_CUBIC)
  q=cv2.GaussianBlur((D*255).astype('float32'),(5,5),0)[...,None]/255;return (im*(1-q)+v*q).clip(0,255).astype('uint8')
def ext(x,top,mode='row',mb='row',dark=(1,.45),dtop=(1,1),f=50,seam=8,lisse=81):
  """prolonge x jusqu'à 1920. mode/mb = 'row' (dernière ligne étirée, lissée peu à peu) ou 'copy' (mêmes motifs recopiés plus loin, sans retournement)."""
  x=x.astype('float32');h=x.shape[0];B=H-top-h;c=x.shape[2] if x.ndim==3 else 0
  if top<0: x=x[-top:];h=x.shape[0];top=0
  if B<0: x=x[:H-top];h=x.shape[0];B=0
  def row(r,n):
    z=r.mean(0)[None].repeat(n,0);v=cv2.GaussianBlur(z,(lisse,1),0).reshape(z.shape);k=np.linspace(0,1,n).clip(0,1)[:,None]*1.0;k=np.minimum(1,k*(1.6 if lisse<200 else 7));k=k[...,None] if c else k;return z*(1-k)+v*k
  o=[x]
  if B:
    if mb=='copy':
      src=x[h-B-f:h];k=np.linspace(0,1,f)[:,None,None] if c else np.linspace(0,1,f)[:,None];x=x.copy();x[h-f:]=x[h-f:]*(1-k)+src[:f]*k;o=[x,src[f:]]
    else:o=[x,row(x[h-seam:h-1],B)]
  if top:
    if mode=='copy':
      src=x[:top+f];k=np.linspace(1,0,f)[:,None,None] if c else np.linspace(1,0,f)[:,None];y=o[0].copy();y[:f]=y[:f]*(1-k)+src[top:top+f]*k;o[0]=y;o=[src[:top]]+o
    else:o=[row(x[1:seam],top)[::-1]]+o
  r=np.concatenate(o,0);g=np.interp(np.arange(H),[0,max(top,1),top+h-120 if B else H,H],[dtop[1],dtop[0],dark[0],dark[1]])
  return r*(g[:,None,None] if c else 1)
def save(p,im,a=None):
  im=im.clip(0,255).astype('uint8')
  if a is None:cv2.imwrite(p,im,[1,95])
  else:cv2.imwrite(p,np.dstack([im,a.clip(0,255).astype('uint8')]))
def planche(ps,out,bg=(255,0,255),h=889):
  L=[]
  for p in ps:
    d=cv2.imread(p,-1)
    if d.ndim==3 and d.shape[2]==4:o=d[...,3:]/255;d=(d[...,:3]*o+np.array(bg)*(1-o)).astype('uint8')
    L.append(cv2.resize(d,(round(d.shape[1]*h/d.shape[0]),h)))
  cv2.imwrite(out,np.hstack(L))
