"""cablewhere.py <key> <rod name> [n] [u0 u1]: which skin point a rod or cable comes nearest to, on each step (28 Dec 2026)."""
import sys,io,contextlib
KEY_,PN_=sys.argv[1:3]; NB_=int(sys.argv[3]) if len(sys.argv)>3 else 12; U0,U1=(float(x) for x in (sys.argv[4:6] or (0,1))); sys.argv=["free.py",KEY_,"dry"]; o=io.StringIO()
with contextlib.redirect_stdout(o): exec(compile(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/free.py",encoding="utf8").read(),"free.py","exec"))
import numpy as np
C_=CH[KEY_]; B_=[p for p in C_["machine"] if p["name"]==PN_][0]; print({k:v for k,v in B_.items() if k!="mat"})
def pt(v,tr): return np.array(v,float) if isinstance(v,(list,tuple)) else np.array(tr[v["track"]],float)+np.array(v.get("off",[0,0,0]),float)
for i_ in range(NB_+1):
    u=U0+(U1-U0)*i_/NB_; q=q_at(u); P,I=FK.state(q); P=np.asarray(P); tr=C_["track"](q,I); print("u %.3f"%u,end=" ")
    try: a,b=pt(B_["a"],tr),pt(B_["b"],tr)
    except Exception as e: print(repr(e),B_,list(tr)); break
    X=P[isb]; t=np.clip((X-a)@(b-a)/((b-a)@(b-a)),0,1); d=np.linalg.norm(X-a-t[:,None]*(b-a),axis=1)-B_["size"][0]; j=int(np.argmin(d)); print("near %.4f at"%d[j],np.round(X[j],3).tolist(),"cable minus skin (mm)",np.round((a+t[j]*(b-a)-X[j])*1000,1).tolist(),top[isb][j],"cable place %.2f"%t[j],"from",np.round(a,2).tolist(),"to",np.round(b,2).tolist())
