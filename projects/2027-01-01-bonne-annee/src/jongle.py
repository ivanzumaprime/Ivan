#!/usr/bin/env python3
"""« FOOTBALLISTIQUEMENT » : trajectoire d'un petit ballon qui tombe sur la tête d'Ivan, rebondit deux fois, tient en équilibre, puis roule dans son dos quand il tourne vraiment la tête (27,5 s).
Le point d'appui est mesuré sur le contour réel des cheveux (fg/), image par image. Repère du rush. Usage (dossier projet) : python3 src/jongle.py → a/jongle.js (120 points/s)"""
import json,cv2,numpy as np
from concurrent.futures import ThreadPoolExecutor
from scipy.ndimage import gaussian_filter1d as gf
I0,I1=757,848;r=74.;g=5200.;TL=25.60;TR=27.46;N=4
def prof(i):
  a=cv2.GaussianBlur(cv2.imread(f'fg/{i+1:04d}.webp',-1)[...,3],(0,0),3);h=(a>130);y=np.where(h.any(0),h.argmax(0),1900).astype('f');t=int(y[250:830].min());l=np.where(h[t+110,:])[0];return y,(l[0]+l[-1])/2
with ThreadPoolExecutor(4) as ex:Q=list(ex.map(prof,range(I0,I1+1)))
Y=gf(np.array([q[0] for q in Q]),1.6,axis=0);XM=gf(np.array([q[1] for q in Q]),3.)
u=np.arange(-r+2,r-1);arc=np.sqrt(r*r-u*u)
def appui(t,x): # hauteur du centre du ballon posé sur les cheveux (il s'y enfonce de 9 px)
  k=min(max(t*30-I0,0),len(Y)-1.001);a=int(k);f=k-a;c=np.clip(x+u,0,1079);o=lambda j:(np.interp(c,np.arange(1080),Y[j])-arc).min();return o(a)*(1-f)+o(a+1)*f+9
xm=lambda t:np.interp(t*30-I0,np.arange(len(XM)),XM)
T=np.arange(I0*N,I1*N+1)/(30*N);H=[(TL,92.),(None,24.)];b=[];t0=TL
for _,h in H:d=2*np.sqrt(2*h/g);b.append((t0,t0+d,h));t0+=d
X=[];Z=[];A=[];C=[];libre=None;rot=-2.2;px=None
for t in T:
  eq=np.exp(-.7*max(0,t-t0))*11*np.sin(2*np.pi*.85*(t-t0)) if t>t0 else 0
  if libre is None:
    d=eq-(950*max(0,t-TR)**2) if t>TR else eq;x=xm(t)+6+d+(26*max(0,TL-t)/.4);y=appui(t,x)
    if t<TL:y-=.5*g*(TL-t)**2+60*(TL-t)
    for a,c,h in b:
      if a<=t<c:y-=4*h*((t-a)/(c-a))*(1-(t-a)/(c-a))
    if t>TR+.05:
      p=(appui(t,x-14)-appui(t,x+14))/28 if x>60 else 9
      if p>1.15:v=((x-X[-1])*30*N,max(0,(y-Z[-1])*30*N));libre=(t,x,y,min(v[0],-190),v[1])
  if libre is not None:
    s=t-libre[0];x=libre[1]+libre[3]*s;y=libre[2]+libre[4]*s+.5*g*s*s
  if px is not None:rot+=(x-px)/r+( .0085*max(0,TL-t)/.4)
  px=x;X.append(round(float(x),2));Z.append(round(float(y),2));A.append(round(float(rot),4));C.append(round(float(max([.13*np.exp(-30*(t-a))*np.cos(30*(t-a)) if t>=a else 0 for a,_,_ in b]+[0])),4))
json.dump(dict(t0=I0/30,n=30*N,r=r,x=X,y=Z,a=A,c=C),open('a/jongle.js','w'));s=open('a/jongle.js').read();open('a/jongle.js','w').write('window.JONGLE='+s+';')
print('posé à',round(t0,2),'s ; quitte la tête à',None if libre is None else round(libre[0],2),'; positions :',[(round(float(T[k]),2),X[k],Z[k]) for k in range(0,len(T),24)])
