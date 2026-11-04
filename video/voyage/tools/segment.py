import sys
from rembg import remove, new_session
from PIL import Image
s=new_session(sys.argv[1])
for i in (1,2,3):
    im=Image.open(f'assets/img{i}.png').convert('RGB')
    m=remove(im,session=s,only_mask=True)
    m.save(f'assets/mask{i}.png')
print('ok')
