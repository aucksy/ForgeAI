"""handgap.py <key> <L|R> <u ..>: how near the skin of one hand is to the trunk and the shorts, per finger and palm (29 Dec 2026)."""
import sys,io,contextlib
A_=sys.argv; k_,s_,us_=A_[1],A_[2],[float(x) for x in A_[3:]]; sys.argv=["free.py",k_,"dry"]; o_=io.StringIO()
with contextlib.redirect_stdout(o_): exec(compile(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/free.py",encoding="utf8").read(),"free.py","exec"))
if "M_" not in globals(): from armfk import *
T_=np.asarray(top); rx=np.asarray(rest)[:,0] if "rest" in globals() else None
for u in us_:
    q=q_at(u); st=FK.state(q); P=np.asarray(st[0]); h=np.nonzero(M_["hand."+s_])[0]; b_=np.nonzero(np.array([str(t).startswith(("spine","root","pelvis","upperleg")) for t in T_])&isb)[0]
    N=BG.normals(P,FACES) if "FACES" in globals() else None; r={}
    for i in h:
        d=np.linalg.norm(P[b_]-P[i],axis=1); j=b_[d.argmin()]; g=float(d.min()) if N is None else float((P[i]-P[j])@N[j]); t=str(T_[i]); r[t]=min(r.get(t,9.),g)
    print("u",u,{k:round(v*1000) for k,v in sorted(r.items())})
