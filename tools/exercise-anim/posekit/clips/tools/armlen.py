import sys,io,contextlib
k=sys.argv[1]; us=[float(x) for x in sys.argv[2:]]; sys.argv=["free.py",k,"dry"]; o=io.StringIO()
with contextlib.redirect_stdout(o): exec(compile(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/free.py",encoding="utf8").read(),"free.py","exec"))
for u in us:
    q=q_at(u); _,I=FK.state(q,False); j=I["L"]; n=np.linalg.norm; S_,E,W,H=(np.asarray(j[x],float) for x in("sh","elbow","wrist","hand")); print(u,"up %.3f fore %.3f wrist-hand %.3f elbow-hand %.3f sh-hand %.3f"%(n(E-S_),n(W-E),n(H-W),n(H-E),n(H-S_)),"bend",round(j["elbow_bend"],1),"miss",round(j.get("hand_mm",0),1),"sh",S_.round(3),"E",E.round(3),"W",W.round(3),"H",H.round(3))
