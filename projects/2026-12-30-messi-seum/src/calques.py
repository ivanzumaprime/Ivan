import sys;sys.path.insert(0,'../../tools');from calques_lib import *
# story 1 : redressée (elle est penchée sur du noir), pleine largeur, centrée
i1=cv2.imread('a/story1.jpg');h1=1614;M=cv2.getPerspectiveTransform(np.float32([[96,83],[873,43],[934,1212],[158,1252]]),np.float32([[0,0],[1080,0],[1080,h1],[0,h1]]))
s1=cv2.warpPerspective(i1,M,(1080,h1),flags=cv2.INTER_LANCZOS4);T=(H-h1)//2
s1c=s1.astype('float32');n_=235;kk=np.interp(np.arange(n_),[n_-45,n_],[1,0])[:,None,None];s1c[:n_]=s1c[:n_]*(1-kk)+s1c[n_:2*n_]*kk;s1c=s1c.astype('uint8')  # sans l'en-tête, pour le dessous de la story 2
x=s1.astype('float32');f=40;src=x[230:230+T+f];q=np.linspace(1,0,f)[:,None,None];x[:f]=x[:f]*(1-q)+src[T:]*q;top=src[:T]
r=ext(x,0,mb='row')  # bas : prolongé
O=np.concatenate([top,x],0);O=ext(O,0,mb='row',dark=(1,.6),lisse=301);save('a/s1.jpg',O)
# story 2 : carte Cristiano et étiquette séparées ; dessous, la même photo sans la carte (story 1 recalée)
s=1080/756;i2=load('a/story2.jpg',s=s);i2=np.vstack([i2,i2[-1:].repeat(max(0,H-i2.shape[0]),0)])[:H]
F=lambda p:(p[0]*s,p[1]*s)
card=poly(i2.shape,[(36,139),(345,106),(358,114),(414,622),(406,634),(92,672),(78,664),(22,152)],F);lab=np.zeros((H,W),'uint8')
x0,y0,x1,y1,r_=[int(v*s) for v in (419.5,296.5,705,349,7)];cv2.rectangle(lab,(x0+r_,y0),(x1-r_,y1),255,-1);cv2.rectangle(lab,(x0,y0+r_),(x1,y1-r_),255,-1)
for cx in (x0+r_,x1-r_):
  for cy in (y0+r_,y1-r_):cv2.circle(lab,(cx,cy),r_,255,-1,cv2.LINE_AA)
o=cv2.ORB_create(6000);g=lambda z:cv2.cvtColor(z,cv2.COLOR_BGR2GRAY);m2=np.where(cv2.dilate(card|lab,np.ones((31,31)))>0,0,255).astype('uint8');m2[:210]=0;m2[1780:]=0
k1,d1=o.detectAndCompute(g(s1),None);k2,d2=o.detectAndCompute(g(i2),m2);mt=[m for m,n in cv2.BFMatcher(cv2.NORM_HAMMING).knnMatch(d1,d2,k=2) if m.distance<.75*n.distance]
Hm,ok=cv2.findHomography(np.float32([k1[m.queryIdx].pt for m in mt]),np.float32([k2[m.trainIdx].pt for m in mt]),cv2.RANSAC,4);print('recalage',len(mt),int(ok.sum()))
w=cv2.warpPerspective(s1c,Hm,(W,H),flags=cv2.INTER_LANCZOS4);v=cv2.warpPerspective(np.full(s1.shape[:2],255,'uint8'),Hm,(W,H))
hole=cv2.dilate(card|lab,np.ones((23,23)));q=cv2.GaussianBlur(hole.astype('float32'),(11,11),0)[...,None]/255
c=i2.astype('float32');d=(i2[~(hole>0)&(v>250)].mean(0)-w[~(hole>0)&(v>250)].mean(0));w=(w.astype('float32')+d*.6);
miss=(hole>0)&(v<250);bg=c*(1-q)+w*q
if miss.any(): bg=cv2.inpaint(bg.clip(0,255).astype('uint8'),cv2.dilate(miss.astype('uint8'),np.ones((9,9))),5,cv2.INPAINT_TELEA)
R0=203;md=np.median(c[:R0,int(610*s):int(625*s)+20],axis=1)[:,None];hq=q[:R0];bg=bg.astype('float32');bg[:R0]=c[:R0]*(1-hq)+md*hq
print('trou',int(miss.sum()));save('a/s2.jpg',bg);save('a/s2_carte.png',i2,card);save('a/s2_mot.png',i2,cv2.GaussianBlur(lab,(3,3),0))
planche(['a/s1.jpg','a/s2.jpg','a/s2_carte.png','a/s2_mot.png'],'/tmp/l2.jpg',h=640)
