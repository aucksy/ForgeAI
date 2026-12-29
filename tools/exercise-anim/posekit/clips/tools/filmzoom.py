"""filmzoom.py <out.png> <folder/key>@<step 0..1>@<x0,y0,x1,y1 as shares of the picture> ...  : near pictures out of finished films, side by side, 620 px high."""
import sys,glob,cv2,numpy as np
H="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/"; R=[]
for a in sys.argv[2:]:
    k,u,b=a.split('@'); f=sorted(glob.glob(H+k+'.v*.mp4'))[-1]; c=cv2.VideoCapture(f); n=int(c.get(7)); c.set(1,min(n-1,int(float(u)*n))); ok,im=c.read()
    h,w=im.shape[:2]; x0,y0,x1,y1=map(float,b.split(',')); im=im[int(y0*h):int(y1*h),int(x0*w):int(x1*w)]; s=620/im.shape[0]; im=cv2.resize(im,None,fx=s,fy=s,interpolation=cv2.INTER_CUBIC)
    cv2.putText(im,k.split('/')[-1][:22]+' '+u,(6,16),0,.45,(0,0,200),1); R.append(im); R.append(np.full((620,4,3),0,np.uint8))
cv2.imwrite(sys.argv[1],np.hstack(R[:-1])); print(sys.argv[1],w,h)
