"""hipbar.py <key> <part> <u..>: hip, knee and shoulder joint from the middle of one bar (y = back, z = up), and the skin gap by height (29 Dec 2026)."""
import sys,io,contextlib
A_=list(sys.argv); k_,part_,us_=A_[1],A_[2],[float(x) for x in A_[3:]]; sys.argv=["free.py",k_,"dry"]; o_=io.StringIO()
with contextlib.redirect_stdout(o_): exec(compile(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/free.py",encoding="utf8").read(),"free.py","exec"))
if "M_" not in globals(): from armfk import *
b=[p for p in S["machine"]["parts"] if p["name"]==part_][0]; c=np.array([0,b["a"][1],b["a"][2]])
for u in us_:
    q=q_at(u); st=FK.state(q); P=np.asarray(st[0]); J=st[1] if len(st)>1 else None
    X=P[isb]; m=np.abs(X[:,0])<.2; T_=np.asarray(top)[isb]; leg=np.array([str(t).startswith(("upperleg","pelvis","spine")) for t in T_])&m
    print("u",u,"root",np.round(q["root"],3).tolist() if "root" in q else "", "legL",np.round(q.get("leg.L",q.get("foot.L",[0])),3).tolist(),"front skin y at height from the bar:",{round(h,2):round(float(X[leg&(np.abs(X[:,2]-c[2]-h)<.012)][:,1].min()-c[1]),3) if (leg&(np.abs(X[:,2]-c[2]-h)<.012)).any() else None for h in(-.15,-.1,-.05,0,.05,.1,.15)})
