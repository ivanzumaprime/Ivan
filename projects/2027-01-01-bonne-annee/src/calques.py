# Calques de « Bonne année 2027 » à partir des images d'Ivan (dossier UP). Usage (dossier projet) : python3 src/calques.py [cr7|photo|velo|ldc|divers|emo|tout]
import sys,os,glob,json,subprocess,shutil,numpy as np,cv2
from PIL import Image
sys.path.insert(0,'../../tools');from calques_lib import *
UP=os.environ.get('UP','/mnt/user-data/uploads');Q=sys.argv[1] if len(sys.argv)>1 else 'tout'
src=lambda p:(glob.glob(f'{UP}/{p}*') or [None])[0]
def net(im,k=.45,s=1.6): return np.clip(im.astype('f')*(1+k)-cv2.GaussianBlur(im,(0,0),s).astype('f')*k,0,255).astype('uint8')
def matte(a,b): subprocess.run(['python3','../../tools/detourage_isnet.py','isnet-general-use',a,b],check=True,capture_output=True)
if Q in('cr7','tout') and src('954c4951'):
  # Cristiano tête baissée (maillot du Portugal), seul sur un fond sombre (texte et entraîneur retirés)
  Image.open(src('954c4951')).convert('RGB').crop((330,836,941,1672)).save('/tmp/src_cr7.png');matte('/tmp/src_cr7.png','/tmp/cr7_cut0.png')
  im=cv2.imread('/tmp/cr7_cut0.png',-1);a=solid(im[...,3],9,150);x0,x1=60,430;c=im[95:,x0:x1,:3];a=a[95:,x0:x1];s=2.65
  c=cv2.resize(c,None,fx=s,fy=s,interpolation=cv2.INTER_CUBIC);a=cv2.resize(a,None,fx=s,fy=s,interpolation=cv2.INTER_CUBIC)
  c=net(cv2.bilateralFilter(c,7,14,5),.5,2.0);a=cv2.GaussianBlur(a,(5,5),0);a=np.clip((a.astype('f')-70)*1.55,0,255).astype('uint8');save('a/cr7.png',c,a);print('cr7',c.shape)
if Q in('photo','tout') and src('aaa1e332'):
  # photo de Cristiano avec le Portugal (médaillon d'une affiche) → tirage propre pour le mur
  c=cv2.imread(src('aaa1e332'))[200:820,440:941];cv2.imwrite('/tmp/cr.png',c);matte('/tmp/cr.png','/tmp/cr_a.png')
  a=cv2.imread('/tmp/cr_a.png',-1)[...,3].astype('f')/255;h,w=c.shape[:2];yy,xx=np.mgrid[0:h,0:w];d=np.hypot(xx-249,yy-321);ins=np.clip((239-d)/46,0,1);ins=ins*ins*(3-2*ins);tete=np.clip((a-.5)*4,0,1)*(yy<190)*(xx>150)*(xx<400)
  m=np.maximum(ins,cv2.GaussianBlur(tete.astype('f'),(3,3),0))[...,None];fond=cv2.GaussianBlur(c,(0,0),40).astype('f')*.15+np.array([62,52,196],'f')*.85;fond*=(1.05-.35*(yy/h))[...,None];o=c*m+fond*(1-m)
  cv2.imwrite('a/ph_cr7.jpg',cv2.resize(o[18:466,86:422],None,fx=1.6,fy=1.6,interpolation=cv2.INTER_CUBIC).clip(0,255).astype('uint8'),[1,94]);print('photo cr7')
if Q in('velo','tout'):
  # Vélodrome vide : texte et logos retirés, cadré sur la tribune « MARSEILLE »
  im=cv2.imread(src('c0eb7e5d'));h,w=im.shape[:2];m=np.zeros((h,w),'uint8')
  for (x0,y0,x1,y1,t) in [(165,160,985,450,120),(45,165,95,335,70)]:z=im[y0:y1,x0:x1];m[y0:y1,x0:x1]|=(z.min(2)>t).astype('uint8')*255
  m=cv2.dilate(m,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(15,15)));sm=cv2.resize(im,(w//2,h//2),interpolation=cv2.INTER_AREA);v=cv2.inpaint(sm,(cv2.resize(m,(w//2,h//2))>0).astype('uint8'),9,cv2.INPAINT_TELEA);v=cv2.resize(v,(w,h),interpolation=cv2.INTER_CUBIC)
  k=cv2.GaussianBlur(m,(9,9),0)[...,None]/255.;o=(im*(1-k)+v*k).astype('uint8');c=net(cv2.resize(o[80:1091,256:825],(1080,1920),interpolation=cv2.INTER_CUBIC),.5,1.8).astype('f')
  save('a/velo.jpg',c*np.interp(np.arange(1920),[0,180,420,760,900,1920],[.9,.45,.25,.3,1,1])[:,None,None]);print('velo')
if Q in('ldc','tout'):
  # CR7 2018 avec la coupe : haut de l'anse complété, décor prolongé en haut et en bas (les ballons 1000 cachent le bas)
  im=cv2.imread(src('cbfd9245'));x=cv2.resize(im,(1080,round(im.shape[0]*1080/im.shape[1])),interpolation=cv2.INTER_AREA).astype('f');T=400;h=x.shape[0];r=x[1:6].mean(0);hx0,hx1=308,402
  bg=r.copy();bg[hx0-14:hx1+14]=np.linspace(r[hx0-16],r[hx1+16],hx1-hx0+28);haut=cv2.GaussianBlur(np.repeat(bg[None],T,0),(241,1),0)*np.linspace(.62,1,T)[:,None,None];g=np.random.default_rng(3).normal(0,2.2,haut.shape[:2]).astype('f');haut=haut+cv2.GaussianBlur(g,(3,3),0)[...,None]
  for k in range(1,13):
    q=np.sqrt(1-(k/13)**2);c=(hx0+hx1)/2;a0,a1=int(c-(hx1-hx0)/2*q),int(c+(hx1-hx0)/2*q)
    if a1-a0>3: haut[T-k,a0:a1]=cv2.resize(x[2,hx0:hx1][None],(a1-a0,1),interpolation=cv2.INTER_AREA)[0]
  y=np.concatenate([haut,x],0);B=1920-y.shape[0];y=np.concatenate([y,np.tile(np.array([24,52,38],'f'),(B,1080,1))],0);k=np.interp(np.arange(1920),[0,T+h-330,T+h-20,1920],[1,1,0,0])[:,None,None];save('a/cr7_ldc.jpg',y*k+np.array([20,30,22])*(1-k));print('ldc')
if Q in('divers','tout'):
  g=lambda p:Image.open(src(p))
  Image.open(src('9143ea91')).convert('RGB').resize((1080,1920),Image.LANCZOS).save('a/violet.jpg',quality=94);g('966ae377').convert('RGBA').save('a/gouiri.png')
  Image.open('../2026-12-08-rush0473/a/om.png').resize((460,640),Image.LANCZOS).save('a/om.png')
  # perso : calques articulés (src/perso.py de noel-parodie) + vignette des 52 semaines
  os.makedirs('/tmp/pp/a',exist_ok=True);g('00b412dd').convert('RGBA').save('/tmp/pp/a/perso.png');subprocess.run(['python3',os.path.abspath('../2026-12-25-noel-parodie/src/perso.py')],cwd='/tmp/pp',check=True)
  for f in glob.glob('/tmp/pp/a/p_*.png'):shutil.copy(f,'a/')
  Image.open('/tmp/pp/a/perso.png').crop((150,10,870,730)).resize((300,300),Image.LANCZOS).save('a/mini.png')
  # Espagne 2010 / 2026 : image entière, tribune prolongée en haut, fondu bleu nuit en bas
  x=load(src('5fb2bfbb'),1,0,0,None,1179)[6:-8,16:-16];x=cv2.resize(x,(1080,round(x.shape[0]*1080/x.shape[1])),interpolation=cv2.INTER_AREA);im=ext(x,552,'copy','row',(1,.3),(1,.42),60,8,301).astype('f');h=552+x.shape[0]
  k=np.interp(np.arange(1920),[0,h-6,h+110,1920],[0,0,1,1])[:,None,None];save('a/espagne.jpg',im*(1-k)+np.array([38,17,7])*k);print('espagne',x.shape)
  # photos du mur : recadrages 3:4 d'affiches déjà envoyées
  L=[('1e6ac2f1',.40),('55d26e30',.36),('88bd1af8',.46),('db833900',.45),('93b9b351',.48),('fb91a314',.42),('4ecf8cd8',.5),('4820dc37',.5)];R=[('32484a81',.45),('5c807bf4',.35),('a693f3aa',.5),('8cff161f',.5),('348d55a9',.5),('3a4e3551',.0)]
  for k,(p,cy) in enumerate(L):
    if not src(p):p,cy=R.pop(0)
    im=g(p).convert('RGB');w,h=im.size;cw,ch=(w,w*4/3) if w*4/3<=h else (h*.75,h);x0,y0=(w-cw)/2,(h-ch)*cy;im.crop((int(x0),int(y0),int(x0+cw),int(y0+ch))).resize((450,600),Image.LANCZOS).save(f'a/ph{k}.jpg',quality=92);print('ph',k,p)
