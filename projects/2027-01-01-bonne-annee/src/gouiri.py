#!/usr/bin/env python3
"""Insert « l'OM va ENFIN remporter un trophée » : photo d'Ivan (Gouiri avec la Coupe de France, déjà détourée) nettoyée, masque de la coupe (reflet), écusson de l'OM rond.
Usage (dossier projet) : python3 src/gouiri.py <png d'Ivan>  → a/gouiri_coupe.png, a/coupe_masque.js, a/om_rond.png"""
import sys,cv2,base64,numpy as np
im=cv2.imread(sys.argv[1],-1);a=im[...,3].astype('f');a=np.clip((a-24)/215,0,1)
n,l,s,_=cv2.connectedComponentsWithStats((a>.1).astype('uint8'),connectivity=8);a*=(l==1+s[1:,4].argmax());im[...,3]=(a*255).astype('uint8');im[im[...,3]==0]=0;cv2.imwrite('a/gouiri_coupe.png',im)
hs=cv2.cvtColor(im[...,:3],cv2.COLOR_BGR2HSV);m=a.copy();m[392:]=0;m*=1-np.clip((hs[...,1].astype('f')-75)/30,0,1)*(hs[...,2]>90);m=cv2.GaussianBlur(cv2.morphologyEx(m,cv2.MORPH_CLOSE,np.ones((5,5))),(0,0),1.1)*a
q=np.dstack([np.full(im.shape,255,'uint8')[...,:3],(m*255).astype('uint8')])[:400];open('a/coupe_masque.js','w').write('window.COUPE="data:image/png;base64,'+base64.b64encode(cv2.imencode('.png',q)[1]).decode()+'";')
o=cv2.imread('../2026-12-08-rush0473/a/om.png',-1);y,x=np.mgrid[0:o.shape[0],0:900];al=o[...,3]>128;r=np.where(al[:,450])[0];c=[k for k in r if k>160 and k<1135];cy=(c[0]+c[-1])/2;R=(c[-1]-c[0])/2;print('rond',cy,R)
o[...,3]=(o[...,3]*np.clip(R+.5-np.hypot(x-449.5,y-cy),0,1)).astype('uint8');cv2.imwrite('a/om_rond.png',o[int(cy-R)-2:int(cy+R)+3]);print('OK')
