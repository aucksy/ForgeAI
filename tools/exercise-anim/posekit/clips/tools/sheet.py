"""sheet.py <out.png> <key> ...: first two rows of free/<key>.png side by side, 3 clips per line."""
import cv2,sys,numpy as np
o=[]
for k in sys.argv[2:]:
    im=cv2.imread(f"../free/{k}.png") if "/" not in k else cv2.imread(k); h=im.shape[0]//3; im=im[:2*h]; im=cv2.resize(im,(560,int(im.shape[0]*560/im.shape[1])),interpolation=cv2.INTER_AREA); cv2.putText(im,k.split("/")[-1],(4,14),0,.5,(0,0,200),1); o.append(im)
H=max(i.shape[0] for i in o); o=[np.vstack([i,np.full((H-i.shape[0],560,3),255,np.uint8)]) for i in o]
while len(o)%3: o.append(np.full_like(o[0],255))
cv2.imwrite(sys.argv[1],np.vstack([np.hstack(o[i:i+3]) for i in range(0,len(o),3)]))
