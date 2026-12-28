"""armin.py <key> [n]: where (u, side, skin point, trunk or arm) the arm is deepest in the trunk - the same measure as flow_checks."""
import sys,io,contextlib
KEY_=sys.argv[1]; NB_=int(sys.argv[2]) if len(sys.argv)>2 else 4; sys.argv=["free.py",KEY_,"dry"]; o=io.StringIO()
with contextlib.redirect_stdout(o): exec(compile(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/free.py",encoding="utf8").read(),"free.py","exec"))
for i_ in range(NB_+1):
    P,I=FK.state(q_at(i_/NB_)); r=FC.frame(P,b.F[isb[b.F].all(1)],REST,M_,SETS,I); print("u %.2f"%(i_/NB_),{k:round(float(r[k]),4) for k in("arm_trunk.L","arm_trunk.R","fore_upper.L","arm_leg.L","elbow.L","arm.L","wrist.L")},"E",[round(float(x),3) for x in I["L"]["elbow"]],"S",[round(float(x),3) for x in I["L"]["sh"]])
