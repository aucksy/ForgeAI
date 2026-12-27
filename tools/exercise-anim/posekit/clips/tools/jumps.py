"""jumps.py <key>: every film frame: place u, lowest skin, and the biggest change of step (a pop), with its place."""
import sys,io,contextlib
k=sys.argv[1]; sys.argv=["free.py",k,"dry","check=30"]; o=io.StringIO()
with contextlib.redirect_stdout(o): exec(compile(open("free.py",encoding="utf8").read(),"free.py","exec"))
import numpy as np
n=int(K_[-1][0]*30); L=None; ps=[]
for f in range(0,n):
    q=q_at(u_at(f/30)); P,I=FK.state(q); X=P[isb]; ps.append(X); d2=np.linalg.norm(ps[f]-2*ps[f-1]+ps[f-2],axis=1) if f>1 else np.zeros(1); i=int(d2.argmax()); print(f,"u",round(u_at(f/30),3),"low",round(float(X[:,2].min()),4),"root z",round(q["root"][2],3),"foot z",round(q["foot.L"][2],3),"pitch",round(q["foot.L"][3],1),"jump",round(float(d2.max()),4),"at",X[i].round(2).tolist() if f>1 else "")
