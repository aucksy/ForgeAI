"""series.py <key> <name,name..> <u0> <u1> <n>: how measured numbers of a clip (miss.R, twist.R, hand_z.R, elbow.R ..) go over u (29 Dec 2026)."""
import sys,io,contextlib
A_=list(sys.argv); k_=A_[1]; NMX_=A_[2].split(","); U0_,U1_,NN_=float(A_[3]),float(A_[4]),int(A_[5]); sys.argv=["free.py",k_,"dry"]; o_=io.StringIO()
with contextlib.redirect_stdout(o_): exec(compile(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/free.py",encoding="utf8").read(),"free.py","exec"))
if "M_" not in globals(): from armfk import *
for i in range(NN_):
    u=U0_+(U1_-U0_)*i/(NN_-1); P,I=FK.state(q_at(u)); r=FC.frame(P,b.F[isb[b.F].all(1)],REST,M_,SETS,I); print("u %.3f"%u,*[f"{k} {float(r[k]):.3f}" for k in NMX_ if k in r])
