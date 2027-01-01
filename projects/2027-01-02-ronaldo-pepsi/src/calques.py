# Calques : Ivan (image au prénom, texte retiré → réécrit en code), Messi, main + canette (crop), CR7
import glob,cv2,numpy as np,base64
g=lambda p:cv2.imread(glob.glob(f'/mnt/user-data/uploads/{p}*')[0],-1)
iv=g('27543d93');m=np.zeros(iv.shape[:2],'uint8');cv2.fillPoly(m,[np.array([[240,460],[282,380],[300,330],[322,300],[350,262],[375,240],[405,226],[430,214],[470,208],[505,205],[540,207],[580,216],[605,226],[632,246],[655,258],[680,290],[700,330],[722,360],[740,410],[745,520],[1024,560],[1024,1024],[0,1024],[0,560]])],255,cv2.LINE_AA)
o=iv.copy();b=iv[...,:3].astype(int);h=np.arange(iv.shape[0])[:,None]
txt=((h<300)&((b.min(2)>150)|((b[...,0]>b[...,2]+22)&(b[...,0]<110)&(h<262)))).astype('uint8');txt=cv2.dilate(txt,np.ones((3,3)));txt[300:]=0
o[...,3]=np.minimum(iv[...,3],cv2.GaussianBlur(m,(5,5),0));o[...,3]=np.where(txt>0,0,o[...,3]);o[:300,:,3]=cv2.GaussianBlur(o[:300,:,3],(3,3),0);cv2.imwrite('a/ivan.png',o)
me=g('7f875b76');cv2.imwrite('a/messi.png',me);cv2.imwrite('a/cr7.png',g('0dbaa371'))
c=me.copy()[0:330,0:430];k=np.zeros(c.shape[:2],'uint8');cv2.fillPoly(k,[np.array([[0,40],[240,0],[430,40],[430,262],[330,262],[268,250],[262,300],[120,330],[0,330]])],255,cv2.LINE_AA);k=cv2.GaussianBlur(k,(9,9),0);c[...,3]=np.minimum(c[...,3],k);c[300:,:,3]=c[300:,:,3];c=cv2.resize(c,None,fx=2.4,fy=2.4,interpolation=cv2.INTER_LANCZOS4);cv2.imwrite('a/canette.png',c)
open('src/main.js','w').write(f"window.MAIN='data:image/png;base64,{base64.b64encode(open('a/canette.png','rb').read()).decode()}';window.MAINDIM=[{c.shape[1]},{c.shape[0]}];")
bg=np.array([190,120,40]);L=[]
for p in('ivan','messi','canette','cr7'):
  i=cv2.imread(f'a/{p}.png',-1);A=i[...,3:]/255;i=(i[...,:3]*A+bg*(1-A)).astype('uint8');L.append(cv2.resize(i,(round(i.shape[1]*800/i.shape[0]),800)))
cv2.imwrite('/tmp/p.jpg',np.hstack(L))
