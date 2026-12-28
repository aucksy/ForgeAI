"""ballwhere.py <key> <part> [n]: when (u) and where the skin is deepest inside a ball that moves (point of "track")."""
import sys,io,contextlib
KEY_,PN_=sys.argv[1:3]; NB_=int(sys.argv[3]) if len(sys.argv)>3 else 12; sys.argv=["free.py",KEY_,"dry"]; o=io.StringIO()
with contextlib.redirect_stdout(o): exec(compile(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/free.py",encoding="utf8").read(),"free.py","exec"))
B_=[p for p in CH[KEY_]["machine"] if p["name"]==PN_][0]; nm_=top[isb]
for i_ in range(NB_+1):
    q=q_at(i_/NB_); P,I=FK.state(q); P=np.asarray(P)[isb]; c=np.array([a+k for a,k in zip(q["pt."+B_["at"]["track"]],B_["at"].get("off",(0,0,0)))],float); d=np.linalg.norm(P-c,axis=1)-B_["size"][0]; j=int(np.argmin(d)); print("u %.3f nearest %.4f"%(i_/NB_,d[j]),nm_[j],P[j].round(3).tolist(),"ball",c.round(3).tolist())
