"""padgap.py <key> <pad name> <u ..>: how a sloped arm pad lies under the upper arm: nearest skin of the arm in 4 pieces from the elbow (0) to the shoulder, the trunk, and how far the pad's top is from the shoulder joint along the arm (29 Dec 2026)."""
import sys,io,contextlib
A_=sys.argv; k_,nm_,us_=A_[1],A_[2],[float(x) for x in A_[3:]]; sys.argv=["free.py",k_,"dry"]; o_=io.StringIO()
with contextlib.redirect_stdout(o_): exec(compile(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/free.py",encoding="utf8").read(),"free.py","exec"))
p=[p for p in S["machine"]["parts"] if p["name"]==nm_][0]; M=pk.M4(tuple(p["rot"]),np.array(p["at"],float)); T_=np.asarray(top); up=np.array([str(t).startswith("upperarm") and str(t).endswith(".L") for t in T_]); tr=np.array([str(t).startswith("spine") for t in T_])
for u in us_:
    q=q_at(u); P=np.asarray(FK.state(q)[0]); a=FK.side(q,"L"); E=np.array(a["elbow"]); Sh=np.array(a["shoulder"]) if "shoulder" in a else FK.b.M[FK.b.i["upperarm01.L"]][:3,3]; d=(Sh-E)/np.linalg.norm(Sh-E); s=(P[up]-E)@d; g=BG.box(P[up],M,p["size"])
    e=M[:3,3]+M[:3,1]*p["size"][1]/2; print("u",u,"arm gap mm, elbow to shoulder:",[round(1000*float(g[(s>=x*.068)&(s<(x+1)*.068)].min())) for x in range(4)],"trunk",round(1000*float(BG.box(P[tr],M,p["size"]).min())),"top edge to the shoulder joint (cm)",round(100*float(np.linalg.norm(Sh-E)-(e-E)@d),1))
