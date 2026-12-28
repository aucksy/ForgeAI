"""handpos.py <key> <u>..: where the hands, elbows, shoulders, hips, knees and ankles are (both sides, real x), to put handles and pads there."""
import sys,io,contextlib
KEY_=sys.argv[1]; UU_=[float(x) for x in sys.argv[2:]] or [0,.5,1]; sys.argv=["free.py",KEY_,"dry"]; o=io.StringIO()
with contextlib.redirect_stdout(o): exec(compile(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/free.py",encoding="utf8").read(),"free.py","exec"))
import numpy as np
f=lambda v:"["+" ".join("%+.3f"%x for x in np.asarray(v,float))+"]"
for u in UU_:
    q=q_at(u); _,I=FK.state(q,False); print("u",u,"root",f(q["root"]))
    for s,m in(("L",1),("R",-1)): print(" ",s,*(f"{n} {f(I[s][n])}" for n in("hand","elbow","sh","hip","knee","ankle") if n in I[s]),"handle",f(np.array(q["hand."+s][3:6])*[m,1,1]) if "hand."+s in q else "","bend",*(round(I[s][k],1) for k in("elbow_bend","knee_bend","wrist_off","twist") if k in I[s]))
