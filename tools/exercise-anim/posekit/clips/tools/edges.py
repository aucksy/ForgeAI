"""edges.py <dir ..>: which films are cut off at the edge of the drawn picture (28 Dec 2026: the foot of donkey_kick left the picture half way, and only the places start and end were in the camera's sum).
The drawing has a white border round it; every clip prints how far its drawing goes on each side; "CUT" = it reaches the same last line in many frames AND the last line crosses the drawing (2 or more strokes, or a run of more than 40 px)."""
import glob,sys,os,re,numpy as np,cv2
for d in sys.argv[1:]:
    last={}
    for f in sorted(glob.glob(f"{d}/*.mp4"),key=os.path.getmtime): last[re.split(r"\.v+\d",os.path.basename(f))[0]]=f
    for k,f in sorted(last.items()):
        c=cv2.VideoCapture(f); F=[]
        while True:
            ok,x=c.read()
            if not ok: break
            F.append(np.abs(x.astype(int)-255).sum(2)>60)
        A=np.any(F[::2],0); r,co=np.where(A.any(1))[0],np.where(A.any(0))[0]; b=dict(left=co[0],right=co[-1],top=r[0],bottom=r[-1]); out=[]
        for s,v in b.items():
            n=0; most=0
            for m in F[::2]:
                g=m[:,v-(-1 if s=="left" else 1)] if s in("left","right") else m[v-(-1 if s=="top" else 1)]; e=np.flatnonzero(np.diff(np.concatenate([[0],g.astype(int),[0]]))); q=(e[1::2]-e[::2]); q=q[q>1]
                if len(q)>=2 or (len(q) and q.max()>40): n+=1; most=max(most,int(q.sum()))
            if n>=3: out.append(f"{s} in {n} of {len(F[::2])} pictures, {most} px")
        print(d,os.path.basename(f),{s:int(v) for s,v in b.items()},("CUT "+"; ".join(out)) if out else "",flush=True)
