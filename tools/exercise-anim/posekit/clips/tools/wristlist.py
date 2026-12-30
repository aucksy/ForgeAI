"""wristlist.py <key> <L|R> <u> ..: wrist bend, the way of the forearm and of the hand at each moment, left-hand values (30 Dec 2026)."""
import sys,io,contextlib
A_=sys.argv; KEY_,S_,us_=A_[1],A_[2],[float(x) for x in A_[3:]]; sys.argv=["free.py",KEY_,"dry"]; o_=io.StringIO()
with contextlib.redirect_stdout(o_): exec(compile(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/free.py",encoding="utf8").read(),"free.py","exec"))
m_=np.array([1 if S_=="L" else -1,1,1.])
for u in us_:
    P,I=FK.state(q_at(u)); h=lambda n:np.array(b.head(n+"."+S_),float)*m_; e,w,f=h("lowerarm01"),h("wrist"),h("finger3-1"); un_=lambda v:v/np.linalg.norm(v); a,c=un_(w-e),un_(f-w); print("%.3f"%u,"wrist %.0f"%math.degrees(math.acos(np.clip(a@c,-1,1))),"forearm",a.round(2),"hand",c.round(2),"wrist z %.3f tip z %.3f"%(w[2],float(h("finger3-3")[2])))
