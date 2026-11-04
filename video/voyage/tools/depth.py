import onnxruntime as ort, numpy as np
from PIL import Image
s=ort.InferenceSession('tools/models/depth-anything-v2-small.onnx',providers=['CPUExecutionProvider'])
inp=s.get_inputs()[0].name
for i in (1,2,3):
    im=Image.open(f'assets/img{i}.png').convert('RGB')
    W,H=im.size
    w,h=518,924  # multiples of 14, ~aspect
    x=np.asarray(im.resize((w,h),Image.BICUBIC),np.float32)/255
    x=(x-[0.485,0.456,0.406])/[0.229,0.224,0.225]
    x=x.transpose(2,0,1)[None].astype(np.float32)
    d=s.run(None,{inp:x})[0].squeeze()
    d=(d-np.percentile(d,1))/(np.percentile(d,99.5)-np.percentile(d,1))
    d=np.clip(d,0,1)
    Image.fromarray((d*255).astype(np.uint8)).resize((W,H),Image.BICUBIC).save(f'assets/depth{i}_raw.png')
print('ok')
