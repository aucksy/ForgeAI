"""lowest.py <key> [n]: the lowest skin point (and which body part) at n places: feet in the floor."""
import sys,io,contextlib
KEY_=sys.argv[1]; NB_=int(sys.argv[2]) if len(sys.argv)>2 else 12; sys.argv=["free.py",KEY_,"dry"]; o=io.StringIO()
with contextlib.redirect_stdout(o): exec(compile(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/free.py",encoding="utf8").read(),"free.py","exec"))
import numpy as np
for i_ in range(NB_+1):
    P,I=FK.state(q_at(i_/NB_)); X=np.asarray(P); X=np.where(isb[:,None],X,9.); j=int(np.argmin(X[:,2])); q=q_at(i_/NB_); print("u %.3f low %.4f"%(i_/NB_,X[j,2]),X[j].round(3).tolist(),[k for k in M_ if M_[k][j]][:2],"footL",np.round(q["foot.L"],3).tolist(),"R",np.round(q["foot.R"],3).tolist())
