"""armup.py <key> <L|R> <u> [u ..]: the joints of one arm in the room and how far the upper arm leans off upright (degrees). 28 Dec 2026."""
import sys,io,contextlib
A_=sys.argv; k,s_,us_=A_[1],A_[2],[float(x) for x in A_[3:]]; sys.argv=["free.py",k,"dry"]; o_=io.StringIO()
with contextlib.redirect_stdout(o_): exec(compile(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/free.py",encoding="utf8").read(),"free.py","exec"))
for u in us_:
    I=FK.state(q_at(u))[1][s_]; a,b_,c=(np.asarray(I[n],float)[:3] for n in("sh","elbow","wrist")); d=a-b_
    print(u,"shoulder",a.round(3),"elbow",b_.round(3),"wrist",c.round(3),"lean",round(math.degrees(math.acos(d[2]/np.linalg.norm(d))),1),"along the body",round(math.degrees(math.atan2(d[0],d[2])),1))
