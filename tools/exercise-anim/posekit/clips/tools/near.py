"""near.py <key> <part name> <u> [u ..]: which skin is nearest to one part of the machine (bone=head: only this part of the body): depth, bone and place (29 Dec 2026)."""
import sys,io,contextlib
BN_=[x[5:] for x in sys.argv if x.startswith("bone=")]; A_=[x for x in sys.argv if not x.startswith("bone=")]; k_,part_,us_=A_[1],A_[2],[float(x) for x in A_[3:]]; sys.argv=["free.py",k_,"dry"]; o_=io.StringIO()
with contextlib.redirect_stdout(o_): exec(compile(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/free.py",encoding="utf8").read(),"free.py","exec"))
if "M_" not in globals(): from armfk import *
for u in us_:
    q=q_at(u); P=np.asarray(FK.state(q)[0]); p=[p for p in S["machine"]["parts"] if p["name"]==part_][0]; wh=lambda v:np.array([a+b_ for a,b_ in zip(q["pt."+v["track"]],v.get("off",(0,0,0)))] if isinstance(v,dict) and "track" in v else v,float)
    X=P[isb]; T_=np.asarray(top)[isb]
    if p.get("held"): m_=~(M_["hand.L"]|M_["hand.R"])[isb]; X,T_=X[m_],T_[m_]
    if "a" in p: a,b_=wh(p["a"]),wh(p["b"]); d=b_-a; l=float(np.linalg.norm(d)); d/=l; t=(X-a)@d; Y=np.stack([np.linalg.norm(X-a-t[:,None]*d,axis=1)-p["size"][0],np.abs(t-l/2)-l/2],1); v=np.linalg.norm(np.maximum(Y,0),axis=1)+np.minimum(Y.max(1),0)
    elif p["shape"]=="box": v=BG.box(X,pk.M4(tuple(p.get("rot",(0,0,0))),wh(p["at"])),p["size"])
    else: v=np.linalg.norm(X-wh(p["at"]),axis=1)-p["size"][0]
    if BN_: v=np.where(np.array([str(t).startswith(tuple(BN_)) for t in T_]),v,9.)
    o=np.argsort(v); seen=[]; r=[]
    for i in o[:3000]:
        if T_[i] not in seen: seen.append(T_[i]); r.append(f"{T_[i]} {v[i]:.4f} at {np.round(X[i],3).tolist()}")
        if len(r)==4: break
    print("u",u,"|"," | ".join(r))
