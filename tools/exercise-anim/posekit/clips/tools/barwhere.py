"""barwhere.py <key> <u> <radius> [track names a b | w]: where the skin comes nearest to a bar across the body (x), per slice of x: side view numbers for a front rack and the like."""
import sys,io,contextlib
KEY_,U0_,R0_=sys.argv[1],float(sys.argv[2]),float(sys.argv[3]); sys.argv=["free.py",KEY_,"dry"]; o=io.StringIO()
with contextlib.redirect_stdout(o): exec(compile(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/free.py",encoding="utf8").read(),"free.py","exec"))
import numpy as np
q=q_at(U0_); P,I=FK.state(q); w=np.asarray(CH[KEY_]["track"](q,I).get("w") or CH[KEY_]["track"](q,I)["m"],float); P=np.asarray(P)[isb]
d=np.hypot(P[:,1]-w[1],P[:,2]-w[2])-R0_
for a in np.arange(0,.42,.03):
    m=(P[:,0]>=a)&(P[:,0]<a+.03); j=np.where(m)[0][np.argmin(d[m])]; print("x %.2f gap %.4f at y %+.3f z %+.3f from the bar"%(a,d[j],P[j,1]-w[1],P[j,2]-w[2]))
