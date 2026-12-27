"""where.py <key> [part]: the deepest points of the skin in (or nearest to) each part of the machine, at every named pose. Numbers by part: distance (m, - = inside), place, bone region."""
import sys,io,contextlib
k,*pt=sys.argv[1:]; sys.argv=["free.py",k,"dry","check=60"]; o=io.StringIO()
with contextlib.redirect_stdout(o): exec(compile(open("free.py",encoding="utf8").read(),"free.py","exec"))
import numpy as np
for n,u in C.get("at",{"start":0,"end":1}).items():
    q=q_at(u); P,I=FK.state(q); X=P[isb]; wh=lambda p:[a+b_ for a,b_ in zip(q["pt."+p["track"]],p.get("off",(0,0,0)))] if isinstance(p,dict) and "track" in p else p
    J={f"{j}.{s}":np.asarray(I[s][j],float) for s in "LR" for j in("hip","knee","ankle")}
    for s in "LR": FK.trunk(q,s=="R"); a=FK.side(q,s) if "hand."+s in q else {}; J.update({f"{j}.{s}":np.asarray(v,float) for j,v in a.items() if j in("sh","elbow","wrist","hand") and np.shape(v)==(3,)})
    for p in S["machine"]["parts"]:
        if pt and p["name"] not in pt: continue
        X=P[isb&~(M_["hand.L"]|M_["hand.R"])] if p.get("held") else P[isb]
        if "a" in p: a,b_=(np.array(wh(p[c]),float) for c in "ab"); d=b_-a; l=max(1e-9,float(np.linalg.norm(d))); d=d/l; t=(X-a)@d; Y=np.stack([np.linalg.norm(X-a-t[:,None]*d,axis=1)-p["size"][0],np.abs(t-l/2)-l/2],1); v=np.linalg.norm(np.maximum(Y,0),axis=1)+np.minimum(Y.max(1),0)
        elif p["shape"]=="ball": v=np.linalg.norm(X-np.array(wh(p["at"]),float),axis=1)-p["size"][0]
        else: M=pk.M4(tuple(p.get("rot",(0,0,0))),np.array(wh(p["at"]),float)); Y=np.abs((X-M[:3,3])@M[:3,:3])-np.array(p["size"])/2; v=np.linalg.norm(np.maximum(Y,0),axis=1)+np.minimum(Y.max(1),0)
        i=int(v.argmin()); near=min(J,key=lambda j:np.linalg.norm(J[j]-X[i])); print(n,p["name"],round(float(v[i]),4),X[i].round(3).tolist(),"near",near,J[near].round(3).tolist(),"points inside",int((v<0).sum()))
