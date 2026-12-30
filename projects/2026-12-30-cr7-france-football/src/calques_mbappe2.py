import sys;sys.path.insert(0,'../../tools');from calques_lib import *
k=dict(s=1.0,x0=60,y0=0,y1=1462);im=load('a/mbappe2.jpg',**k);a=solid(alpha('/tmp/mt_mb2.png',**k));T=50
save('a/n_fond.jpg',ext(plate(im,a),T,'row','copy',dark=(1,.5)));save('a/n_joueur.png',ext(im,T,dark=(1,.5)),ext(a,T))
planche(['a/n_fond.jpg','a/n_joueur.png'],'/tmp/l1.jpg')
