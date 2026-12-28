"""rodwhere.py <key> <rod part> [n]: where the skin (without the hands) is deepest inside a rod part, at n+1 places."""
import sys,io,contextlib
KEY_,PN_=sys.argv[1:3]; NB_=int(sys.argv[3]) if len(sys.argv)>3 else 6; sys.argv=["free.py",KEY_,"dry"]; o=io.StringIO()
with contextlib.redirect_stdout(o): exec(compile(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/free.py",encoding="utf8").read(),"free.py","exec"))
import numpy as np
B_=[p for p in CH[KEY_]["machine"] if p["name"]==PN_][0]
for i_ in range(NB_+1):
    q=q_at(i_/NB_); P,I=FK.state(q); X=np.asarray(P)[isb&~(M_["hand.L"]|M_["hand.R"])]; wh=lambda p:[a+b_ for a,b_ in zip(q["pt."+p["track"]],p.get("off",(0,0,0)))] if isinstance(p,dict) else p
    if "at" in B_ and B_["shape"]=="box":
        M=pk.M4(tuple(B_.get("rot",(0,0,0))),np.array(wh(B_["at"]),float)); L=(X-M[:3,3])@M[:3,:3]; Y=np.abs(L)-np.array(B_["size"])/2; v=np.linalg.norm(np.maximum(Y,0),axis=1)+np.minimum(Y.max(1),0); j=int(np.argmin(v)); print("u %.3f dist %.4f at"%(i_/NB_,v[j]),np.round(X[j],3).tolist(),"box",np.round(M[:3,3],3).tolist(),"in the box",np.round(L[j],3).tolist()); continue
    if B_["shape"]=="ball": c=np.array(wh(B_["at"]),float); v=np.linalg.norm(X-c,axis=1)-B_["size"][0]; j=int(np.argmin(v)); print("u %.3f dist %.4f at"%(i_/NB_,v[j]),np.round(X[j],3).tolist(),"ball",np.round(c,3).tolist()); continue
    a,b2=(np.array(wh(B_[k]),float) for k in "ab"); d=b2-a; l=np.linalg.norm(d); d=d/l; t=(X-a)@d; Y=np.stack([np.linalg.norm(X-a-t[:,None]*d,axis=1)-B_["size"][0],np.abs(t-l/2)-l/2],1); v=np.linalg.norm(np.maximum(Y,0),axis=1)+np.minimum(Y.max(1),0); j=int(np.argmin(v)); print("u %.3f dist %.4f at"%(i_/NB_,v[j]),np.round(X[j],3).tolist(),"rod",np.round(a,3).tolist(),np.round(b2,3).tolist())
