import onnxruntime as ort,numpy as np,sys
from PIL import Image
so=ort.SessionOptions(); so.intra_op_num_threads=4
s=ort.InferenceSession('tools/models/swin2sr-realworld-x4.onnx',so,providers=['CPUExecutionProvider'])
T,P=160,16
for i in map(int,sys.argv[1:]):
    im=np.asarray(Image.open(f'assets/img{i}.png').convert('RGB'),np.float32)/255
    H,W,_=im.shape
    out=np.zeros((H*4,W*4,3),np.float32); wsum=np.zeros((H*4,W*4,1),np.float32)
    ys=list(range(0,H-T,T-2*P))+[H-T]; xs=list(range(0,W-T,T-2*P))+[W-T]
    win=np.ones((T*4,T*4,1),np.float32)
    r=np.minimum(np.arange(T*4)+1,np.arange(T*4)[::-1]+1)/(P*4); r=np.clip(r,0,1)
    win=(r[:,None]*r[None,:])[...,None]+1e-4
    for y in ys:
        for x in xs:
            t=im[y:y+T,x:x+T].transpose(2,0,1)[None]
            o=s.run(None,{'pixel_values':t})[0][0].transpose(1,2,0)[:T*4,:T*4]
            out[y*4:(y+T)*4,x*4:(x+T)*4]+=o*win; wsum[y*4:(y+T)*4,x*4:(x+T)*4]+=win
        print(i,y,flush=True)
    out=np.clip(out/wsum,0,1)
    Image.fromarray((out*255+.5).astype(np.uint8)).save(f'assets/img{i}_x4.png')
